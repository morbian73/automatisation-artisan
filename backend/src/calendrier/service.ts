// Service calendrier : lit les horaires, les congés, les rendez-vous et l'agenda externe, puis
// délègue le calcul à la fonction pure `calculerCreneaux`. C'est aussi le SEUL endroit où un
// rendez-vous est créé, avec les trois protections de la règle 2 de CLAUDE.md :
//   1. verrou par artisan (une seule réservation à la fois pour un même artisan) ;
//   2. revérification complète de la disponibilité (agenda externe compris) sous ce verrou ;
//   3. contrainte EXCLUDE en base, dernière ligne de défense.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';

import type { Dependances } from '../dependances.ts';
import type { RendezVous } from '../generated/prisma/client.ts';
import { ErreurAgenda } from './agenda.ts';
import { calculerCreneaux, type DemiJournee, type Intervalle } from './creneaux.ts';

export interface FenetreRecherche {
  maintenant: DateTime;
  dureeMin: number;
  dateMin?: DateTime | undefined;
  dateMax?: DateTime | undefined;
  horizonJours?: number | undefined;
  joursPreferes?: readonly number[] | undefined;
  demiJournee?: DemiJournee | undefined;
  delaiMinReservationMin?: number | undefined;
}

const paris = (d: Date): DateTime => DateTime.fromJSDate(d, { zone: FUSEAU_HORAIRE });

/** Durée d'intervention de l'artisan pour une catégorie ; `null` s'il ne la réalise pas. */
export async function dureeIntervention(
  deps: Pick<Dependances, 'bdd'>,
  artisanId: string,
  categorieId: string,
): Promise<number | null> {
  const lien = await deps.bdd.artisanCategorie.findUnique({
    where: { artisan_id_categorie_id: { artisan_id: artisanId, categorie_id: categorieId } },
    include: { categorie: true },
  });
  if (lien === null) return null;
  return lien.duree_min ?? lien.categorie.duree_defaut_min;
}

/** Créneaux libres d'un artisan. Lève `ErreurAgenda` si l'agenda externe est injoignable. */
export async function creneauxArtisan(
  deps: Pick<Dependances, 'bdd' | 'agenda'>,
  artisanId: string,
  f: FenetreRecherche,
): Promise<Intervalle[]> {
  const debutFenetre = (f.dateMin ?? f.maintenant).minus({ days: 1 });
  const finFenetre = (f.dateMax ?? f.maintenant.plus({ days: f.horizonJours ?? 14 })).plus({
    days: 1,
  });
  const bornes = { lt: finFenetre.toJSDate() };
  const apres = { gt: debutFenetre.toJSDate() };

  const [horaires, indisponibilites, rendezVous, agenda] = await Promise.all([
    deps.bdd.horaireTravail.findMany({ where: { artisan_id: artisanId } }),
    deps.bdd.indisponibilite.findMany({
      where: { artisan_id: artisanId, debut: bornes, fin: apres },
    }),
    deps.bdd.rendezVous.findMany({
      where: { artisan_id: artisanId, statut: 'confirme', debut: bornes, fin: apres },
    }),
    deps.agenda.occupations(artisanId, debutFenetre, finFenetre),
  ]);

  const occupes: Intervalle[] = [
    ...indisponibilites.map((i) => ({ debut: paris(i.debut), fin: paris(i.fin) })),
    ...rendezVous.map((r) => ({ debut: paris(r.debut), fin: paris(r.fin) })),
    ...agenda,
  ];

  return calculerCreneaux({
    maintenant: f.maintenant,
    horaires,
    occupes,
    dureeMin: f.dureeMin,
    ...(f.dateMin === undefined ? {} : { dateMin: f.dateMin }),
    ...(f.dateMax === undefined ? {} : { dateMax: f.dateMax }),
    ...(f.horizonJours === undefined ? {} : { horizonJours: f.horizonJours }),
    ...(f.joursPreferes === undefined ? {} : { joursPreferes: f.joursPreferes }),
    ...(f.demiJournee === undefined ? {} : { demiJournee: f.demiJournee }),
    ...(f.delaiMinReservationMin === undefined
      ? {}
      : { delaiMinReservationMin: f.delaiMinReservationMin }),
  });
}

export interface DemandeReservation {
  entrepriseId: string;
  artisanId: string;
  debut: DateTime;
  fin: DateTime;
  demandeId?: string | undefined;
  clientId?: string | undefined;
  adresse?: string | undefined;
  /** Titre de l'événement créé dans l'agenda de l'artisan. */
  titre: string;
}

export type ResultatReservation =
  | { ok: true; rendezVous: RendezVous }
  | { ok: false; raison: 'indisponible' | 'erreur_calendrier' };

/** Code PostgreSQL d'une violation de contrainte EXCLUDE. */
function estViolationExclusion(erreur: unknown): boolean {
  const texte = erreur instanceof Error ? `${erreur.name} ${erreur.message}` : '';
  const code =
    typeof erreur === 'object' && erreur !== null && 'code' in erreur ? String(erreur.code) : '';
  return code === '23P01' || /23P01|rendez_vous_sans_chevauchement/.test(texte);
}

class CreneauPris extends Error {}

export async function reserverCreneau(
  deps: Pick<Dependances, 'bdd' | 'agenda' | 'horloge'>,
  d: DemandeReservation,
): Promise<ResultatReservation> {
  let rendezVous: RendezVous;
  try {
    rendezVous = await deps.bdd.$transaction(
      async (tx) => {
        // 1. Verrou par artisan, relâché automatiquement à la fin de la transaction.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${d.artisanId}, 0))`;

        // 2. Revérification complète : le créneau doit encore exister, à la minute près.
        const libres = await creneauxArtisan({ bdd: deps.bdd, agenda: deps.agenda }, d.artisanId, {
          maintenant: deps.horloge(),
          dureeMin: Math.round(d.fin.diff(d.debut, 'minutes').minutes),
          dateMin: d.debut,
          dateMax: d.fin,
          delaiMinReservationMin: 0,
        });
        if (!libres.some((c) => c.debut.toMillis() === d.debut.toMillis())) throw new CreneauPris();

        // 3. Insertion : la contrainte EXCLUDE refuse tout chevauchement résiduel.
        return tx.rendezVous.create({
          data: {
            entreprise_id: d.entrepriseId,
            artisan_id: d.artisanId,
            demande_id: d.demandeId ?? null,
            client_id: d.clientId ?? null,
            debut: d.debut.toJSDate(),
            fin: d.fin.toJSDate(),
            adresse: d.adresse ?? null,
          },
        });
      },
      { timeout: 15_000, maxWait: 15_000 },
    );
  } catch (erreur) {
    if (erreur instanceof CreneauPris || estViolationExclusion(erreur)) {
      return { ok: false, raison: 'indisponible' };
    }
    if (erreur instanceof ErreurAgenda) return { ok: false, raison: 'erreur_calendrier' };
    throw erreur;
  }

  // Événement dans l'agenda de l'artisan. S'il échoue, on annule : pas de RDV « fantôme ».
  try {
    const evenementId = await deps.agenda.creerEvenement({
      artisanId: d.artisanId,
      debut: d.debut,
      fin: d.fin,
      titre: d.titre,
    });
    rendezVous = await deps.bdd.rendezVous.update({
      where: { id: rendezVous.id },
      data: { google_event_id: evenementId },
    });
  } catch {
    await deps.bdd.rendezVous.update({
      where: { id: rendezVous.id },
      data: {
        statut: 'annule',
        annule_le: deps.horloge().toJSDate(),
        motif_annulation: 'agenda_injoignable',
      },
    });
    return { ok: false, raison: 'erreur_calendrier' };
  }
  return { ok: true, rendezVous };
}

/** Annule un rendez-vous confirmé et retire l'événement de l'agenda de l'artisan. */
export async function annulerRendezVous(
  deps: Pick<Dependances, 'bdd' | 'agenda' | 'horloge'>,
  rendezVous: RendezVous,
  motif: string | null,
): Promise<void> {
  await deps.bdd.rendezVous.update({
    where: { id: rendezVous.id },
    data: { statut: 'annule', annule_le: deps.horloge().toJSDate(), motif_annulation: motif },
  });
  if (rendezVous.google_event_id !== null) {
    try {
      await deps.agenda.supprimerEvenement(rendezVous.artisan_id, rendezVous.google_event_id);
    } catch {
      // L'annulation reste valable chez nous ; l'événement sera à retirer à la main.
    }
  }
}
