// Outils liés à l'agenda : zone, disponibilités, réservation, consultation et annulation.
// Tâches 2.05 à 2.09 de la ROADMAP. Rappel : l'agent ne calcule jamais un créneau ; il ne peut
// réserver qu'avec un JETON signé par le backend, et ne confirme que si `etat = "confirme"`.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';
import { z } from 'zod';

import { ErreurAgenda } from '../../calendrier/agenda.ts';
import { choisirPropositions, libelleOral, type Intervalle } from '../../calendrier/creneaux.ts';
import {
  annulerRendezVous,
  creneauxArtisan,
  dureeIntervention,
  reserverCreneau,
} from '../../calendrier/service.ts';
import { estDansZone, type Zone } from '../../calendrier/zone.ts';
import { estMobileFrancais, normaliserTelephone } from '../../commun/telephone.ts';
import { partenairePossible } from '../../dispatch/reseau.ts';
import type {
  Artisan,
  Demande,
  RendezVous,
  ZoneIntervention,
} from '../../generated/prisma/client.ts';
import { ErreurGeocodage } from '../../geocodage/geocodeur.ts';
import { smsAnnulationRdv, smsConfirmationRdv } from '../../notifications/modeles.ts';
import { envoyerNotification } from '../../notifications/service.ts';
import { signerJeton, verifierJeton } from '../../securite/jetons.ts';
import { demandeDeLAppel, enregistrerClient, prevenirArtisans } from '../contexte.ts';
import { definirOutil, messageRepli, type ContexteOutil, type ReponseOutil } from '../types.ts';
import { prendreMessage } from './appel.ts';

const paris = (d: Date): DateTime => DateTime.fromJSDate(d, { zone: FUSEAU_HORAIRE });
const intervalle = (r: { debut: Date; fin: Date }): Intervalle => ({
  debut: paris(r.debut),
  fin: paris(r.fin),
});

export function versZones(zones: readonly ZoneIntervention[]): Zone[] {
  return zones.map((z) => ({
    communes: z.communes,
    centre:
      z.centre_latitude !== null && z.centre_longitude !== null
        ? { latitude: z.centre_latitude, longitude: z.centre_longitude }
        : undefined,
    rayonKm: z.rayon_km ?? undefined,
  }));
}

type ArtisanAvecZones = Artisan & { zones: ZoneIntervention[] };

async function artisansAvecZones(ctx: ContexteOutil): Promise<ArtisanAvecZones[]> {
  return ctx.deps.bdd.artisan.findMany({
    where: { entreprise_id: ctx.entreprise.id, actif: true, supprime_le: null },
    include: { zones: true },
    orderBy: { cree_le: 'asc' },
  });
}

function lieuDe(
  demande: Demande,
): { codeInsee: string; position?: { latitude: number; longitude: number } } | null {
  if (demande.code_insee === null) return null;
  return {
    codeInsee: demande.code_insee,
    ...(demande.latitude !== null && demande.longitude !== null
      ? { position: { latitude: demande.latitude, longitude: demande.longitude } }
      : {}),
  };
}

// ───────────────────────────── verifier_zone ─────────────────────────────

export const verifierZone = definirOutil({
  nom: 'verifier_zone',
  schema: z.object({ adresse_texte: z.string().trim().min(2).max(300) }),
  executer: async (ctx, args) => {
    const { bdd } = ctx.deps;
    let resultats;
    try {
      resultats = await ctx.deps.geocodeur.chercher(args.adresse_texte);
    } catch (erreur) {
      if (!(erreur instanceof ErreurGeocodage)) throw erreur;
      await bdd.demande.upsert({
        where: { appel_id: ctx.appel.id },
        create: {
          entreprise_id: ctx.entreprise.id,
          appel_id: ctx.appel.id,
          adresse: args.adresse_texte,
          etiquette: 'adresse_a_confirmer',
        },
        update: { adresse: args.adresse_texte, etiquette: 'adresse_a_confirmer' },
      });
      return { etat: 'erreur', message_agent: messageRepli(ctx.prenomArtisan), donnees: {} };
    }

    if (resultats.length === 0) {
      return {
        etat: 'adresse_introuvable',
        message_agent:
          'Je ne trouve pas cette adresse. Pouvez-vous me redonner la commune et le code postal ?',
        donnees: {},
      };
    }
    const meilleur = resultats[0];
    const communes = new Set(resultats.map((r) => r.code_insee));
    if (meilleur === undefined || (meilleur.score < 0.6 && communes.size > 1)) {
      return {
        etat: 'adresse_ambigue',
        message_agent: `J’ai plusieurs possibilités : ${resultats.map((r) => r.libelle).join(' ; ')}. Laquelle est la bonne ?`,
        donnees: { propositions: resultats.map((r) => r.libelle) },
      };
    }

    const lieu = { codeInsee: meilleur.code_insee, position: meilleur.position };
    const artisans = await artisansAvecZones(ctx);
    const dansZone = artisans.some((a) => estDansZone(lieu, versZones(a.zones)));

    const donneesDemande = {
      adresse: meilleur.libelle,
      code_postal: meilleur.code_postal,
      commune: meilleur.commune,
      code_insee: meilleur.code_insee,
      latitude: meilleur.position.latitude,
      longitude: meilleur.position.longitude,
      etiquette: meilleur.precise ? null : 'adresse_a_confirmer',
    };
    const existante = await demandeDeLAppel(ctx);
    await bdd.demande.upsert({
      where: { appel_id: ctx.appel.id },
      create: { entreprise_id: ctx.entreprise.id, appel_id: ctx.appel.id, ...donneesDemande },
      update: {
        ...donneesDemande,
        // On ne remplace pas une marque plus importante (démarchage, appel interrompu…).
        etiquette:
          existante?.etiquette !== null &&
          existante?.etiquette !== undefined &&
          existante.etiquette !== 'adresse_a_confirmer'
            ? existante.etiquette
            : donneesDemande.etiquette,
      },
    });

    const adresse = {
      adresse_normalisee: meilleur.libelle,
      code_postal: meilleur.code_postal,
      commune: meilleur.commune,
      code_insee: meilleur.code_insee,
      adresse_precise: meilleur.precise,
    };
    if (!dansZone) {
      const partenaire =
        (ctx.parametres?.partenaires_actifs ?? true) &&
        (await partenairePossible(ctx.deps, ctx.entreprise.id, lieu, existante?.categorie_id));
      return {
        etat: 'hors_zone',
        message_agent:
          `${ctx.prenomArtisan} n’intervient pas à ${meilleur.commune}.` +
          (partenaire ? ' Je peux transmettre votre demande à un confrère de son réseau.' : ''),
        donnees: { ...adresse, dans_zone: false, partenaire_possible: partenaire },
      };
    }
    return {
      etat: 'ok',
      message_agent: `C’est noté : ${meilleur.libelle}.`,
      donnees: { ...adresse, dans_zone: true, partenaire_possible: false },
    };
  },
});

// ───────────────────────────── verifier_disponibilite ─────────────────────────────

const schemaPreferences = z
  .object({
    jours: z.array(z.number().int().min(1).max(7)).max(7).optional(),
    demi_journee: z.enum(['matin', 'apres_midi']).optional(),
    date_min: z.iso.date().optional(),
    date_max: z.iso.date().optional(),
  })
  .optional();

const schemaJetonCreneau = z.object({
  /** entreprise, artisan, catégorie, début et fin (ms), expiration (ms) */
  e: z.string(),
  a: z.string(),
  c: z.string(),
  d: z.number(),
  f: z.number(),
  exp: z.number(),
});

/** Durée de validité d'un créneau proposé : le temps de la conversation. */
const VALIDITE_JETON_MIN = 15;

/**
 * Prépare la demande de l'appel en cours pour DÉPLACER un rendez-vous existant : on reprend la
 * catégorie et l'adresse de l'ancien rendez-vous. Renvoie `null` si ce rendez-vous n'appartient
 * pas à l'appelant.
 */
async function rendezVousDeLAppelant(ctx: ContexteOutil, id: string): Promise<RendezVous | null> {
  if (ctx.appel.numero_appelant === null || !z.uuid().safeParse(id).success) return null;
  return ctx.deps.bdd.rendezVous.findFirst({
    where: {
      id,
      statut: 'confirme',
      demande: { entreprise_id: ctx.entreprise.id },
      client: { telephone: ctx.appel.numero_appelant },
    },
  });
}

async function demandePourDeplacement(
  ctx: ContexteOutil,
  ancien: RendezVous,
): Promise<Demande | null> {
  if (ancien.demande_id === null) return null;
  const origine = await ctx.deps.bdd.demande.findUnique({ where: { id: ancien.demande_id } });
  if (origine === null) return null;
  const copie = {
    client_id: origine.client_id,
    categorie_id: origine.categorie_id,
    description: origine.description,
    adresse: origine.adresse,
    code_postal: origine.code_postal,
    commune: origine.commune,
    code_insee: origine.code_insee,
    latitude: origine.latitude,
    longitude: origine.longitude,
  };
  return ctx.deps.bdd.demande.upsert({
    where: { appel_id: ctx.appel.id },
    create: { entreprise_id: ctx.entreprise.id, appel_id: ctx.appel.id, ...copie },
    update: copie,
  });
}

function refusGaz(ctx: ContexteOutil): ReponseOutil {
  return {
    etat: 'rdv_non_autorise',
    message_agent:
      'En cas d’odeur de gaz, je ne prends pas de rendez-vous : sortez du logement et appelez ' +
      `Urgence Sécurité Gaz au 0 800 47 33 33 ou le 112. ${ctx.prenomArtisan} est prévenu.`,
    donnees: {},
  };
}

export const verifierDisponibilite = definirOutil({
  nom: 'verifier_disponibilite',
  schema: z.object({
    categorie_code: z.string().trim().max(60).optional(),
    urgence: z.boolean().optional(),
    preferences: schemaPreferences,
    rendez_vous_a_deplacer_id: z.string().trim().max(60).optional(),
  }),
  executer: async (ctx, args) => {
    const { bdd } = ctx.deps;
    let demande = await demandeDeLAppel(ctx);
    if (args.rendez_vous_a_deplacer_id !== undefined) {
      const ancien = await rendezVousDeLAppelant(ctx, args.rendez_vous_a_deplacer_id);
      if (ancien === null) {
        return {
          etat: 'introuvable',
          message_agent: 'Je ne retrouve pas ce rendez-vous. Je prends votre message.',
          donnees: {},
        };
      }
      demande = await demandePourDeplacement(ctx, ancien);
    }
    if (demande?.niveau_urgence === 'danger') return refusGaz(ctx);

    const categorie =
      demande?.categorie_id !== null && demande?.categorie_id !== undefined
        ? await bdd.categorieIntervention.findUnique({ where: { id: demande.categorie_id } })
        : args.categorie_code === undefined
          ? null
          : await bdd.categorieIntervention.findUnique({ where: { code: args.categorie_code } });
    if (categorie === null) {
      return {
        etat: 'categorie_manquante',
        message_agent: 'Pouvez-vous me préciser la nature de votre demande ?',
        donnees: {},
      };
    }
    const lieu = demande === null ? null : lieuDe(demande);
    if (demande === null || lieu === null) {
      return {
        etat: 'adresse_manquante',
        message_agent: 'À quelle adresse faut-il intervenir ?',
        donnees: {},
      };
    }
    if (demande.categorie_id === null) {
      demande = await bdd.demande.update({
        where: { id: demande.id },
        data: { categorie_id: categorie.id },
      });
    }

    // Seuls les artisans qui couvrent l'adresse ET réalisent la catégorie sont consultés.
    const artisans = (await artisansAvecZones(ctx)).filter((a) =>
      estDansZone(lieu, versZones(a.zones)),
    );
    if (artisans.length === 0) {
      return {
        etat: 'hors_zone',
        message_agent: `${ctx.prenomArtisan} n’intervient pas à ${demande.commune ?? 'cette adresse'}.`,
        donnees: {
          partenaire_possible:
            (ctx.parametres?.partenaires_actifs ?? true) &&
            (await partenairePossible(ctx.deps, ctx.entreprise.id, lieu, categorie.id)),
        },
      };
    }

    const urgence = demande.urgence || args.urgence === true;
    const pref = args.preferences;
    const dateMin =
      pref?.date_min === undefined
        ? undefined
        : DateTime.fromISO(pref.date_min, { zone: FUSEAU_HORAIRE }).startOf('day');
    const dateMax =
      pref?.date_max === undefined
        ? undefined
        : DateTime.fromISO(pref.date_max, { zone: FUSEAU_HORAIRE }).endOf('day');
    // Jamais au-delà de 60 jours.
    const plafond = ctx.maintenant.plus({ days: 60 });
    const dateMaxBornee =
      dateMax === undefined
        ? undefined
        : dateMax.toMillis() > plafond.toMillis()
          ? plafond
          : dateMax;

    const propositions: { artisan: Artisan; creneau: Intervalle }[] = [];
    try {
      for (const artisan of artisans) {
        const duree = await dureeIntervention(ctx.deps, artisan.id, categorie.id);
        if (duree === null) continue;
        const libres = await creneauxArtisan(ctx.deps, artisan.id, {
          maintenant: ctx.maintenant,
          dureeMin: duree,
          dateMin,
          dateMax: dateMaxBornee,
          // En urgence : au plus tôt, sans tenir compte des préférences de jour.
          horizonJours: urgence ? 3 : 14,
          joursPreferes: urgence ? undefined : pref?.jours,
          demiJournee: urgence ? undefined : pref?.demi_journee,
        });
        for (const creneau of libres) propositions.push({ artisan, creneau });
      }
    } catch (erreur) {
      if (!(erreur instanceof ErreurAgenda)) throw erreur;
      return {
        etat: 'erreur_calendrier',
        message_agent:
          `Je n’arrive pas à consulter l’agenda pour l’instant. Je transmets votre demande, ` +
          `${ctx.prenomArtisan} vous rappelle rapidement.`,
        donnees: {},
      };
    }

    propositions.sort((x, y) => x.creneau.debut.toMillis() - y.creneau.debut.toMillis());
    const uniques = propositions.filter(
      (p, i) =>
        i === 0 || p.creneau.debut.toMillis() !== propositions[i - 1]?.creneau.debut.toMillis(),
    );
    const choisis = choisirPropositions(
      uniques.map((p) => p.creneau),
      3,
    );
    if (choisis.length === 0) {
      const partenaire =
        (ctx.parametres?.partenaires_actifs ?? true) &&
        (await partenairePossible(ctx.deps, ctx.entreprise.id, lieu, categorie.id));
      return {
        etat: 'aucun_creneau',
        message_agent:
          `${ctx.prenomArtisan} est complet sur cette période.` +
          (partenaire
            ? ' Souhaitez-vous que je transmette votre demande à un confrère de confiance de son réseau ?'
            : ' Je peux regarder plus tard, ou prendre votre message.'),
        donnees: { creneaux: [], partenaire_possible: partenaire },
      };
    }

    const exp = ctx.maintenant.plus({ minutes: VALIDITE_JETON_MIN }).toMillis();
    const creneaux = choisis.map((creneau) => {
      const artisan = uniques.find((p) => p.creneau === creneau)?.artisan ?? artisans[0];
      return {
        jeton: signerJeton(
          {
            e: ctx.entreprise.id,
            a: artisan?.id ?? '',
            c: categorie.id,
            d: creneau.debut.toMillis(),
            f: creneau.fin.toMillis(),
            exp,
          },
          ctx.deps.config.JETON_CRENEAU_SECRET,
        ),
        debut: creneau.debut.toISO(),
        fin: creneau.fin.toISO(),
        libelle_oral: libelleOral(creneau),
      };
    });
    return {
      etat: 'ok',
      message_agent:
        `${ctx.prenomArtisan} peut passer ${creneaux.map((c) => c.libelle_oral).join(', ou ')}. ` +
        'Qu’est-ce qui vous convient le mieux ?',
      donnees: { creneaux, urgence },
    };
  },
});

// ───────────────────────────── reserver_creneau ─────────────────────────────

export const reserver = definirOutil({
  nom: 'reserver_creneau',
  schema: z.object({
    jeton_creneau: z.string().trim().min(10).max(2000),
    client: z.object({
      nom: z.string().trim().min(1).max(120),
      telephone: z.string().trim().max(40).optional(),
    }),
    description: z.string().trim().max(2000).optional(),
    rendez_vous_a_deplacer_id: z.string().trim().max(60).optional(),
  }),
  executer: async (ctx, args) => {
    const { bdd } = ctx.deps;
    const jeton = verifierJeton(
      args.jeton_creneau,
      ctx.deps.config.JETON_CRENEAU_SECRET,
      schemaJetonCreneau,
      ctx.maintenant.toMillis(),
    );
    // Jeton falsifié, expiré, ou émis pour une autre entreprise : même réponse.
    if (!jeton.ok || jeton.charge.e !== ctx.entreprise.id) {
      return {
        etat: 'jeton_expire',
        message_agent: 'Un instant, je revérifie les disponibilités.',
        donnees: {},
      };
    }
    const creneau: Intervalle = {
      debut: DateTime.fromMillis(jeton.charge.d, { zone: FUSEAU_HORAIRE }),
      fin: DateTime.fromMillis(jeton.charge.f, { zone: FUSEAU_HORAIRE }),
    };

    const demande = await demandeDeLAppel(ctx);
    if (demande?.niveau_urgence === 'danger') return refusGaz(ctx);
    const lieu = demande === null ? null : lieuDe(demande);
    if (demande === null || lieu === null) {
      return {
        etat: 'adresse_manquante',
        message_agent: 'À quelle adresse faut-il intervenir ?',
        donnees: {},
      };
    }
    const artisan = await bdd.artisan.findFirst({
      where: { id: jeton.charge.a, entreprise_id: ctx.entreprise.id, actif: true },
      include: { zones: true },
    });
    if (artisan === null || !estDansZone(lieu, versZones(artisan.zones))) {
      return {
        etat: 'hors_zone',
        message_agent: `${ctx.prenomArtisan} n’intervient pas à ${demande.commune ?? 'cette adresse'}.`,
        donnees: {},
      };
    }

    const saisi = args.client.telephone;
    const telephone =
      saisi !== undefined && saisi !== '' ? normaliserTelephone(saisi) : ctx.appel.numero_appelant;
    if (telephone === null) {
      return {
        etat: saisi !== undefined && saisi !== '' ? 'telephone_invalide' : 'telephone_manquant',
        message_agent:
          'À quel numéro peut-on vous joindre ? Je vous le relirai chiffre par chiffre.',
        donnees: {},
      };
    }

    let ancien: RendezVous | null = null;
    if (args.rendez_vous_a_deplacer_id !== undefined) {
      ancien = await rendezVousDeLAppelant(ctx, args.rendez_vous_a_deplacer_id);
      if (ancien === null) {
        return {
          etat: 'introuvable',
          message_agent: 'Je ne retrouve pas le rendez-vous à déplacer. Je prends votre message.',
          donnees: {},
        };
      }
    }

    // Même créneau déjà confirmé pour cette demande (l'agent a réessayé) : on renvoie le même RDV.
    const dejaPris = await bdd.rendezVous.findFirst({
      where: { demande_id: demande.id, statut: 'confirme' },
    });
    if (dejaPris !== null) {
      const meme = dejaPris.debut.getTime() === creneau.debut.toMillis();
      return {
        etat: meme ? 'confirme' : 'deja_reserve',
        message_agent: `Votre rendez-vous est bien noté : ${libelleOral(intervalle(dejaPris))}.`,
        donnees: {
          rendez_vous_id: dejaPris.id,
          debut: paris(dejaPris.debut).toISO(),
          fin: paris(dejaPris.fin).toISO(),
          libelle_oral: libelleOral(intervalle(dejaPris)),
        },
      };
    }

    const client = await enregistrerClient(bdd, ctx.entreprise.id, telephone, {
      nom: args.client.nom,
      adresse: demande.adresse ?? undefined,
      code_postal: demande.code_postal ?? undefined,
      commune: demande.commune ?? undefined,
      code_insee: demande.code_insee ?? undefined,
      latitude: demande.latitude ?? undefined,
      longitude: demande.longitude ?? undefined,
    });
    const categorie = await bdd.categorieIntervention.findUnique({ where: { id: jeton.charge.c } });

    const resultat = await reserverCreneau(ctx.deps, {
      entrepriseId: ctx.entreprise.id,
      artisanId: artisan.id,
      debut: creneau.debut,
      fin: creneau.fin,
      demandeId: demande.id,
      clientId: client.id,
      adresse: demande.adresse ?? undefined,
      titre: `${categorie?.nom ?? 'Intervention'} — ${args.client.nom}`,
    });
    if (!resultat.ok) {
      if (resultat.raison === 'mission_en_cours') {
        return {
          etat: 'mission_en_cours',
          message_agent: 'Votre demande a déjà été transmise. Je vérifie son avancement.',
          donnees: { confirmation_autorisee: false },
        };
      }
      if (resultat.raison === 'erreur_calendrier') {
        return { etat: 'erreur', message_agent: messageRepli(ctx.prenomArtisan), donnees: {} };
      }
      return {
        etat: 'indisponible',
        message_agent: 'Ce créneau vient d’être pris, je regarde les autres disponibilités.',
        donnees: {},
      };
    }
    const rdv = resultat.rendezVous;

    await bdd.demande.update({
      where: { id: demande.id },
      data: {
        statut: 'rdv_pris',
        client_id: client.id,
        ...(args.description === undefined || demande.description !== null
          ? {}
          : { description: args.description }),
      },
    });
    if (ancien !== null) {
      await annulerRendezVous(ctx.deps, ancien, 'deplace_par_le_client');
      if (ancien.demande_id !== null && ancien.demande_id !== demande.id) {
        await bdd.demande.update({
          where: { id: ancien.demande_id },
          data: { statut: 'cloturee' },
        });
      }
    }

    // SMS de confirmation : uniquement ici, après un rendez-vous réellement confirmé (tâche 2.08).
    const libelle = libelleOral(creneau);
    let smsEnvoye = false;
    if (estMobileFrancais(telephone)) {
      const envoi = await envoyerNotification(ctx.deps, {
        entreprise_id: ctx.entreprise.id,
        canal: 'sms',
        destinataire: telephone,
        modele: 'confirmation_rdv',
        contenu: smsConfirmationRdv({
          entreprise: ctx.entreprise.raison_sociale,
          prenomArtisan: artisan.prenom,
          creneau: libelle,
          adresse: demande.adresse,
        }),
        cle_idempotence: `confirmation-rdv:${rdv.id}`,
        appel_id: ctx.appel.id,
        demande_id: demande.id,
        rendez_vous_id: rdv.id,
        maintenant: ctx.maintenant,
      });
      smsEnvoye = envoi === 'envoyee' || envoi === 'deja_envoyee';
    }

    return {
      etat: 'confirme',
      message_agent:
        `C’est noté : ${artisan.prenom} passera ${libelle}` +
        `${demande.adresse === null ? '' : `, ${demande.adresse}`}.` +
        (smsEnvoye ? ' Vous allez recevoir un SMS de confirmation.' : ''),
      donnees: {
        rendez_vous_id: rdv.id,
        debut: creneau.debut.toISO(),
        fin: creneau.fin.toISO(),
        libelle_oral: libelle,
        sms_envoye: smsEnvoye,
        ancien_rendez_vous_annule: ancien !== null,
      },
    };
  },
});

// ───────────────────────────── chercher_rdv_client / annuler_rdv ─────────────────────────────

export const chercherRdvClient = definirOutil({
  nom: 'chercher_rdv_client',
  schema: z.object({}).passthrough(),
  executer: async (ctx) => {
    // Recherche par le numéro APPELANT uniquement : on ne révèle pas les RDV d'un autre numéro.
    const appelant = ctx.appel.numero_appelant;
    const rendezVous =
      appelant === null
        ? []
        : await ctx.deps.bdd.rendezVous.findMany({
            where: {
              statut: 'confirme',
              debut: { gte: ctx.maintenant.toJSDate() },
              demande: { entreprise_id: ctx.entreprise.id },
              client: { telephone: appelant },
            },
            orderBy: { debut: 'asc' },
            take: 5,
          });
    if (rendezVous.length === 0) {
      return {
        etat: 'aucun',
        message_agent: 'Je ne trouve pas de rendez-vous à venir avec ce numéro de téléphone.',
        donnees: { rendez_vous: [] },
      };
    }
    const liste = rendezVous.map((r) => ({
      id: r.id,
      debut: paris(r.debut).toISO(),
      libelle_oral: libelleOral(intervalle(r)),
    }));
    return {
      etat: 'ok',
      message_agent: `Je vois votre rendez-vous : ${liste.map((r) => r.libelle_oral).join(' ; ')}.`,
      donnees: { rendez_vous: liste },
    };
  },
});

/** En dessous de ce délai, l'annulation passe par un message à l'artisan. */
const DELAI_MIN_ANNULATION_H = 2;

export const annulerRdv = definirOutil({
  nom: 'annuler_rdv',
  schema: z.object({
    rendez_vous_id: z.string().trim().min(1).max(60),
    motif: z.string().trim().max(300).optional(),
  }),
  executer: async (ctx, args) => {
    const rdv = await rendezVousDeLAppelant(ctx, args.rendez_vous_id);
    if (rdv === null) {
      return {
        etat: 'introuvable',
        message_agent: 'Je ne retrouve pas ce rendez-vous. Je prends votre message.',
        donnees: {},
      };
    }
    const libelle = libelleOral(intervalle(rdv));
    if (paris(rdv.debut).diff(ctx.maintenant, 'hours').hours < DELAI_MIN_ANNULATION_H) {
      const motif = args.motif ? ` Motif : ${args.motif}.` : '';
      const message = await prendreMessage.executer(ctx, {
        message: `Demande d’annulation tardive : rendez-vous ${libelle} maintenu.${motif}`,
      });
      if (message.etat !== 'ok') return message;
      return {
        etat: 'trop_tard',
        message_agent: `Le rendez-vous reste prévu. J’ai enregistré votre demande d’annulation pour ${ctx.prenomArtisan}.`,
        donnees: { libelle_oral: libelle },
      };
    }

    await annulerRendezVous(ctx.deps, rdv, args.motif ?? 'annule_par_le_client');
    if (rdv.demande_id !== null) {
      await ctx.deps.bdd.demande.update({
        where: { id: rdv.demande_id },
        data: { statut: 'cloturee' },
      });
    }
    const appelant = ctx.appel.numero_appelant;
    if (appelant !== null && estMobileFrancais(appelant)) {
      await envoyerNotification(ctx.deps, {
        entreprise_id: ctx.entreprise.id,
        canal: 'sms',
        destinataire: appelant,
        modele: 'annulation_rdv',
        contenu: smsAnnulationRdv({ entreprise: ctx.entreprise.raison_sociale, creneau: libelle }),
        cle_idempotence: `annulation-rdv:${rdv.id}`,
        appel_id: ctx.appel.id,
        rendez_vous_id: rdv.id,
        maintenant: ctx.maintenant,
      });
    }
    await prevenirArtisans(ctx, {
      modele: 'annulation_rdv_artisan',
      contenu: `RDV annulé par le client : ${libelle}.`,
      cle: `annulation-rdv-artisan:${rdv.id}`,
    });
    return {
      etat: 'annule',
      message_agent: `Votre rendez-vous de ${libelle} est bien annulé.`,
      donnees: { rendez_vous_id: rdv.id },
    };
  },
});
