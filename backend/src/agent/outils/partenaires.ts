// Outils liés au réseau de partenaires (tâches 3.05 et 3.09).
// L'agent ne choisit JAMAIS un partenaire et ne confirme rien tant que `etat_mission`
// n'a pas répondu « acceptee ».
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';
import { z } from 'zod';

import { libelleOral } from '../../calendrier/creneaux.ts';
import { normaliserTelephone } from '../../commun/telephone.ts';
import { lancerMission } from '../../dispatch/moteur.ts';
import { demandeDeLAppel, enregistrerClient } from '../contexte.ts';
import { definirOutil } from '../types.ts';
import { verifierDisponibilite } from './calendrier.ts';

export const chercherPartenaire = definirOutil({
  nom: 'chercher_partenaire',
  schema: z.object({
    consentement_transmission: z.boolean().optional(),
    client: z.object({
      nom: z.string().trim().min(1).max(120),
      telephone: z.string().trim().max(40).optional(),
    }),
    description: z.string().trim().max(2000).optional(),
    preferences: z
      .object({
        jours: z.array(z.number().int().min(1).max(7)).max(7).optional(),
        demi_journee: z.enum(['matin', 'apres_midi']).optional(),
        date_min: z.iso.date().optional(),
        date_max: z.iso.date().optional(),
      })
      .optional(),
  }),
  executer: async (ctx, args) => {
    const { bdd } = ctx.deps;
    // Sans accord explicite du client, ses coordonnées ne sortent pas de l'entreprise (RGPD).
    if (args.consentement_transmission !== true) {
      return {
        etat: 'consentement_manquant',
        message_agent:
          'Êtes-vous d’accord pour que je transmette votre demande et vos coordonnées à un ' +
          `artisan partenaire de ${ctx.prenomArtisan} ?`,
        donnees: {},
      };
    }
    const prendreUnMessage = {
      etat: 'aucun_partenaire',
      message_agent:
        `Je n’ai pas de confrère disponible à vous proposer. Je prends votre message et ` +
        `${ctx.prenomArtisan} vous rappellera.`,
      donnees: {},
    };
    if (ctx.parametres !== null && !ctx.parametres.partenaires_actifs) return prendreUnMessage;

    const demande = await demandeDeLAppel(ctx);
    if (demande?.niveau_urgence === 'danger') {
      return {
        etat: 'rdv_non_autorise',
        message_agent:
          'En cas d’odeur de gaz, sortez du logement et appelez Urgence Sécurité Gaz au ' +
          '0 800 47 33 33 ou le 112.',
        donnees: {},
      };
    }
    if (demande === null || demande.categorie_id === null) {
      return {
        etat: 'categorie_manquante',
        message_agent: 'Pouvez-vous me préciser la nature de votre demande ?',
        donnees: {},
      };
    }
    if (demande.code_insee === null) {
      return {
        etat: 'adresse_manquante',
        message_agent: 'À quelle adresse faut-il intervenir ?',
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

    const alreadyBooked = {
      etat: 'deja_reserve',
      message_agent: 'Un rendez-vous existe déjà pour cette demande. Souhaitez-vous le consulter ?',
      donnees: {},
    };
    const existing = await bdd.mission.findUnique({ where: { demande_id: demande.id } });
    if (existing) return etatMission.executer(ctx, { mission_id: existing.id });
    const appointment = await bdd.rendezVous.findFirst({
      where: { demande_id: demande.id, entreprise_id: ctx.entreprise.id, statut: 'confirme' },
      select: { id: true },
    });
    if (appointment) return alreadyBooked;
    // L'agenda peut avoir changé depuis la première proposition au client.
    const availability = await verifierDisponibilite.executer(ctx, {
      preferences: args.preferences,
    });
    if (availability.etat === 'ok') return { ...availability, etat: 'artisan_disponible' };
    if (!['aucun_creneau', 'hors_zone'].includes(availability.etat)) return availability;

    const client = await enregistrerClient(bdd, ctx.entreprise.id, telephone, {
      nom: args.client.nom,
      adresse: demande.adresse ?? undefined,
      code_postal: demande.code_postal ?? undefined,
      commune: demande.commune ?? undefined,
      code_insee: demande.code_insee,
    });
    const aJour = await bdd.demande.update({
      where: { id: demande.id },
      data: {
        client_id: client.id,
        ...(demande.description === null && args.description !== undefined
          ? { description: args.description }
          : {}),
      },
    });
    const categorie = await bdd.categorieIntervention.findUniqueOrThrow({
      where: { id: demande.categorie_id },
    });

    const pref = args.preferences;
    const jour = (iso: string | undefined): DateTime | undefined =>
      iso === undefined ? undefined : DateTime.fromISO(iso, { zone: FUSEAU_HORAIRE });
    const resultat = await lancerMission(ctx.deps, {
      entrepriseId: ctx.entreprise.id,
      demande: aJour,
      categorieId: categorie.id,
      categorieCode: categorie.code,
      urgence: aJour.urgence,
      preferences:
        pref === undefined ? undefined : { jours: pref.jours, demi_journee: pref.demi_journee },
      dateMin: jour(pref?.date_min)?.startOf('day'),
      dateMax: jour(pref?.date_max)?.endOf('day'),
    });
    if (resultat.etat === 'deja_reserve') return alreadyBooked;
    if (resultat.etat === 'aucun_partenaire') return prendreUnMessage;

    return {
      etat: 'recherche_lancee',
      message_agent:
        `Je transmets votre demande à un confrère de confiance du réseau de ${ctx.prenomArtisan}, ` +
        `dans votre secteur. Vous recevrez un SMS de confirmation dès qu’un artisan aura accepté, ` +
        `normalement dans les ${String(resultat.delaiEstimeMin)} prochaines minutes. ` +
        `Si personne n’est disponible, ${ctx.prenomArtisan} vous rappellera. Est-ce que ça vous va ?`,
      donnees: {
        mission_id: resultat.missionId,
        delai_estime_min: resultat.delaiEstimeMin,
        confirmation_autorisee: false,
      },
    };
  },
});

export const etatMission = definirOutil({
  nom: 'etat_mission',
  schema: z.object({ mission_id: z.string().trim().min(1).max(60) }),
  executer: async (ctx, args) => {
    const mission = z.uuid().safeParse(args.mission_id).success
      ? await ctx.deps.bdd.mission.findFirst({
          where: { id: args.mission_id, entreprise_id: ctx.entreprise.id },
          include: { rendez_vous: { include: { entreprise: true } } },
        })
      : null;
    if (mission === null) {
      return {
        etat: 'introuvable',
        message_agent: 'Vous recevrez un SMS dès qu’un artisan aura accepté.',
        donnees: {},
      };
    }
    if (mission.statut === 'acceptee' && mission.rendez_vous !== null) {
      const rdv = mission.rendez_vous;
      const creneau = libelleOral({
        debut: DateTime.fromJSDate(rdv.debut, { zone: FUSEAU_HORAIRE }),
        fin: DateTime.fromJSDate(rdv.fin, { zone: FUSEAU_HORAIRE }),
      });
      return {
        etat: 'acceptee',
        message_agent:
          `C’est confirmé : ${rdv.entreprise.raison_sociale}, artisan partenaire, passera ${creneau}. ` +
          'Vous allez recevoir un SMS de confirmation.',
        donnees: {
          statut: 'acceptee',
          partenaire: rdv.entreprise.raison_sociale,
          debut: DateTime.fromJSDate(rdv.debut, { zone: FUSEAU_HORAIRE }).toISO(),
          fin: DateTime.fromJSDate(rdv.fin, { zone: FUSEAU_HORAIRE }).toISO(),
          libelle_oral: creneau,
        },
      };
    }
    if (mission.statut === 'echec' || mission.statut === 'annulee') {
      return {
        etat: 'echec',
        message_agent: `Aucun artisan n’est disponible sur ce créneau. ${ctx.prenomArtisan} vous rappellera rapidement.`,
        donnees: { statut: mission.statut },
      };
    }
    return {
      etat: 'en_cours',
      message_agent:
        'La recherche est en cours, je n’ai pas encore de confirmation. Vous recevrez un SMS dès ' +
        'qu’un artisan aura accepté.',
      donnees: { statut: mission.statut, confirmation_autorisee: false },
    };
  },
});
