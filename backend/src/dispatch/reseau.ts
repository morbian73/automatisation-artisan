// Réseau de partenaires : construction de la liste des candidats pour une mission.
// Les règles (filtres F1 à F7, score) sont dans `filtrage.ts` (fonctions pures) ; ce fichier
// se contente de lire la base et l'agenda pour remplir les fiches « Candidat ».
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';

import { ErreurAgenda } from '../calendrier/agenda.ts';
import type { DemiJournee, Intervalle } from '../calendrier/creneaux.ts';
import { creneauxArtisan } from '../calendrier/service.ts';
import { distanceKm, estDansZone, type Zone } from '../calendrier/zone.ts';
import type { Dependances } from '../dependances.ts';
import type { Partenariat, Prisma, ZoneIntervention } from '../generated/prisma/client.ts';
import { PARAMETRES_DISPATCH_DEFAUT, type ParametresDispatch } from './delais.ts';
import {
  critereEliminatoire,
  filtrerCandidats,
  ordonnerCandidats,
  type Candidat,
  type DemandeDispatch,
} from './filtrage.ts';

export interface LieuIntervention {
  codeInsee: string;
  position?: { latitude: number; longitude: number } | undefined;
}

export interface PreferencesMission {
  jours?: number[] | undefined;
  demi_journee?: DemiJournee | undefined;
}

export interface RechercheCandidats {
  entrepriseId: string;
  missionId?: string | undefined;
  categorieId: string;
  categorieCode: string;
  urgence: boolean;
  lieu: LieuIntervention;
  fenetreDebut: DateTime;
  fenetreFin: DateTime;
  preferences?: PreferencesMission | undefined;
  maintenant: DateTime;
}

export interface CandidatRetenu {
  candidat: Candidat;
  partenariat: Partenariat;
  creneau: Intervalle;
}

function versZones(zones: readonly ZoneIntervention[]): Zone[] {
  return zones.map((z) => ({
    communes: z.communes,
    centre:
      z.centre_latitude !== null && z.centre_longitude !== null
        ? { latitude: z.centre_latitude, longitude: z.centre_longitude }
        : undefined,
    rayonKm: z.rayon_km ?? undefined,
  }));
}

export function parametresDispatch(config: Dependances['config']): ParametresDispatch {
  return {
    ...PARAMETRES_DISPATCH_DEFAUT,
    delaiReponseUrgenceMin: config.DISPATCH_DELAI_URGENCE_MIN,
    delaiReponseStandardMin: config.DISPATCH_DELAI_STANDARD_MIN,
    delaiReponseLointainMin: config.DISPATCH_DELAI_LOINTAIN_MIN,
    maxPartenairesStandard: config.DISPATCH_MAX_PARTENAIRES,
  };
}

/**
 * Vrai si au moins un partenaire actif (et non bloqué) de l'entreprise couvre ce lieu
 * et, si elle est connue, réalise la catégorie demandée. Simple indication pour l'agent :
 * la vraie sélection (agenda compris) est faite par `candidatsOrdonnes`.
 */
export async function partenairePossible(
  deps: Pick<Dependances, 'bdd'>,
  entrepriseId: string,
  lieu: LieuIntervention,
  categorieId?: string | null,
): Promise<boolean> {
  const partenariats = await deps.bdd.partenariat.findMany({
    where: { apporteur_id: entrepriseId, statut: 'actif', bloque: false },
    include: {
      partenaire: {
        include: {
          artisans: {
            where: { actif: true, supprime_le: null, accepte_missions: true },
            include: { zones: true, categories: true },
          },
        },
      },
    },
  });
  return partenariats.some(
    (p) =>
      p.partenaire.actif &&
      p.partenaire.artisans.some(
        (a) =>
          estDansZone(lieu, versZones(a.zones)) &&
          (categorieId === undefined ||
            categorieId === null ||
            a.categories.some((c) => c.categorie_id === categorieId)),
      ),
  );
}

/**
 * Candidats retenus pour une mission, dans l'ordre de sollicitation (meilleur score d'abord).
 * Un seul artisan par entreprise partenaire.
 */
export async function candidatsOrdonnes(
  deps: Pick<Dependances, 'agenda' | 'config'> & { bdd: Prisma.TransactionClient },
  r: RechercheCandidats,
): Promise<CandidatRetenu[]> {
  const { bdd } = deps;
  const params = parametresDispatch(deps.config);

  const partenariats = await bdd.partenariat.findMany({
    where: { apporteur_id: r.entrepriseId },
    include: {
      partenaire: {
        include: {
          artisans: {
            where: { supprime_le: null },
            include: {
              zones: true,
              categories: { include: { categorie: true } },
              horaires: { take: 1 },
              connexion: true,
            },
            orderBy: { cree_le: 'asc' },
          },
        },
      },
    },
  });
  if (partenariats.length === 0) return [];

  const idsPartenaires = partenariats.map((p) => p.partenaire_id);
  const historique = await bdd.sollicitation.findMany({
    where: {
      entreprise_partenaire_id: { in: idsPartenaires },
      cree_le: { gte: r.maintenant.minus({ days: 90 }).toJSDate() },
    },
    select: { entreprise_partenaire_id: true, mission_id: true, reponse: true, cree_le: true },
  });
  const ilYA30Jours = r.maintenant.minus({ days: 30 }).toMillis();

  const demande: DemandeDispatch = {
    categorieCode: r.categorieCode,
    codeInsee: r.lieu.codeInsee,
    position: r.lieu.position,
    urgence: r.urgence,
    weekendUniquement:
      r.preferences?.jours !== undefined &&
      r.preferences.jours.length > 0 &&
      r.preferences.jours.every((j) => j >= 6),
    souhaite: r.fenetreDebut,
  };

  const creneaux = new Map<string, Intervalle>();
  const partenariatDe = new Map<string, Partenariat>();
  const candidats: Candidat[] = [];

  for (const p of partenariats) {
    const passe = historique.filter((h) => h.entreprise_partenaire_id === p.partenaire_id);
    const repondues = passe.filter((h) => h.reponse !== 'en_attente' && h.reponse !== 'annulee');
    for (const artisan of p.partenaire.artisans) {
      const zones = versZones(artisan.zones);
      const distances = zones
        .filter((z) => z.centre !== undefined && r.lieu.position !== undefined)
        .map((z) =>
          distanceKm(
            r.lieu.position ?? { latitude: 0, longitude: 0 },
            z.centre ?? { latitude: 0, longitude: 0 },
          ),
        );
      const candidat: Candidat = {
        entrepriseId: p.partenaire_id,
        partenariatId: p.id,
        artisanId: artisan.id,
        compteActif: p.statut === 'actif' && p.partenaire.actif && artisan.actif,
        profilComplet:
          artisan.horaires.length > 0 && artisan.zones.length > 0 && artisan.categories.length > 0,
        agendaConnecte: artisan.connexion?.etat === 'active',
        accepteMissions: artisan.accepte_missions,
        categories: artisan.categories.map((c) => c.categorie.code),
        zones,
        accepteUrgences: artisan.accepte_urgences,
        accepteWeekend: artisan.accepte_weekend,
        premierCreneau: null,
        dejaSollicitePourCetteMission:
          r.missionId !== undefined && passe.some((h) => h.mission_id === r.missionId),
        sollicitationsEnAttente: passe.filter((h) => h.reponse === 'en_attente').length,
        bloque: p.bloque,
        priorite: p.priorite,
        distanceKm: distances.length === 0 ? undefined : Math.min(...distances),
        // Taux d'acceptation : seulement à partir de 3 réponses, sinon valeur neutre.
        tauxAcceptation:
          repondues.length < 3
            ? undefined
            : repondues.filter((h) => h.reponse === 'acceptee').length / repondues.length,
        sollicitationsRecentes: passe.filter((h) => h.cree_le.getTime() >= ilYA30Jours).length,
      };

      // L'agenda n'est consulté que si tous les autres critères sont remplis.
      const provisoire = { ...candidat, premierCreneau: r.fenetreDebut };
      if (critereEliminatoire(provisoire, demande, params.maxSollicitationsSimultanees) === null) {
        const lien = artisan.categories.find((c) => c.categorie_id === r.categorieId);
        const duree = lien?.duree_min ?? lien?.categorie.duree_defaut_min;
        if (duree !== undefined) {
          try {
            const libres = await creneauxArtisan(deps, artisan.id, {
              maintenant: r.maintenant,
              dureeMin: duree,
              dateMin: r.fenetreDebut,
              dateMax: r.fenetreFin,
              joursPreferes: r.urgence ? undefined : r.preferences?.jours,
              demiJournee: r.urgence ? undefined : r.preferences?.demi_journee,
            });
            const premier = libres[0];
            if (premier !== undefined) {
              candidat.premierCreneau = premier.debut;
              creneaux.set(artisan.id, premier);
            }
          } catch (erreur) {
            if (!(erreur instanceof ErreurAgenda)) throw erreur;
            // Agenda du partenaire injoignable : il est écarté (F5), on passe au suivant.
          }
        }
      }
      candidats.push(candidat);
      partenariatDe.set(artisan.id, p);
    }
  }

  const { retenus } = filtrerCandidats(candidats, demande, params.maxSollicitationsSimultanees);
  const vus = new Set<string>();
  const resultat: CandidatRetenu[] = [];
  for (const candidat of ordonnerCandidats(retenus, demande)) {
    if (vus.has(candidat.entrepriseId)) continue;
    vus.add(candidat.entrepriseId);
    const creneau = creneaux.get(candidat.artisanId);
    const partenariat = partenariatDe.get(candidat.artisanId);
    if (creneau !== undefined && partenariat !== undefined) {
      resultat.push({ candidat, partenariat, creneau });
    }
  }
  return resultat;
}

export const parisDepuisDate = (d: Date): DateTime =>
  DateTime.fromJSDate(d, { zone: FUSEAU_HORAIRE });
