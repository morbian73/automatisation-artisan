// Outils de base d'un appel : accueil, qualification, prise de message, transfert.
// Tâches 1.06, 1.07 et 1.11 de la ROADMAP.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';
import { z } from 'zod';

import { libelleOral } from '../../calendrier/creneaux.ts';
import { normaliserTelephone } from '../../commun/telephone.ts';
import { smsAlerteUrgence } from '../../notifications/modeles.ts';
import {
  dansPlageHoraire,
  delaiRappelOral,
  demandeDeLAppel,
  enregistrerClient,
  prevenirArtisans,
} from '../contexte.ts';
import { qualifier } from '../qualification.ts';
import { definirOutil, type ContexteOutil } from '../types.ts';

/** Phrase obligatoire dès l'accueil (RGPD : le client sait qu'il parle à une IA). */
export function messageAccueil(
  entreprise: string,
  prenomArtisan: string,
  personnalise: string | null | undefined,
): string {
  const annonce = `Je suis l’assistant virtuel de ${prenomArtisan}. Cet appel est transcrit pour transmettre votre demande.`;
  if (personnalise !== null && personnalise !== undefined && personnalise.trim() !== '') {
    const texte = personnalise.trim();
    // Un message personnalisé ne peut pas faire disparaître l'annonce obligatoire.
    const complet = /assistant virtuel/i.test(texte) && /transcrit/i.test(texte);
    return complet ? texte : `${texte} ${annonce} Comment puis-je vous aider ?`;
  }
  return (
    `Bonjour, vous êtes bien chez ${entreprise}. Je suis l’assistant virtuel de ${prenomArtisan}, ` +
    `qui est actuellement sur un chantier. Cet appel est transcrit pour transmettre votre demande. ` +
    `Comment puis-je vous aider ?`
  );
}

function transfertPossible(
  ctx: ContexteOutil,
): 'ok' | 'transfert_desactive' | 'hors_horaires_transfert' {
  const p = ctx.parametres;
  if (p === null || !p.transfert_actif || p.numero_transfert === null) return 'transfert_desactive';
  const jourOuvre = ctx.maintenant.setZone(FUSEAU_HORAIRE).weekday <= 6;
  if (!jourOuvre || !dansPlageHoraire(ctx.maintenant, p.transfert_debut, p.transfert_fin)) {
    return 'hors_horaires_transfert';
  }
  return 'ok';
}

export const debutAppel = definirOutil({
  nom: 'debut_appel',
  schema: z.object({}).passthrough(),
  executer: async (ctx) => {
    const { bdd } = ctx.deps;
    if (ctx.parametres !== null && !ctx.parametres.assistant_actif) {
      return {
        etat: 'assistant_desactive',
        message_agent:
          'Bonjour. Notre accueil téléphonique est momentanément indisponible. ' +
          'Je suis un assistant virtuel : je peux noter votre nom et votre numéro pour que l’on vous rappelle.',
        donnees: {},
      };
    }

    // Anti-boucle : l'appelant est l'un des numéros de l'assistant (transfert revenu par renvoi).
    const appelant = ctx.appel.numero_appelant;
    if (appelant !== null) {
      const boucle = await bdd.numeroTelephone.findFirst({
        where: { entreprise_id: ctx.entreprise.id, numero: appelant },
      });
      if (boucle !== null) {
        return {
          etat: 'boucle_transfert',
          message_agent:
            `${ctx.prenomArtisan} n’est pas joignable pour l’instant. ` +
            'Je prends votre message et il vous rappellera.',
          donnees: { transfert_possible: false },
        };
      }
    }

    const [metier, client] = await Promise.all([
      ctx.entreprise.metier_id === null
        ? null
        : bdd.metier.findUnique({ where: { id: ctx.entreprise.metier_id } }),
      appelant === null
        ? null
        : bdd.client.findUnique({
            where: {
              entreprise_id_telephone: { entreprise_id: ctx.entreprise.id, telephone: appelant },
            },
          }),
    ]);
    const categories = await bdd.categorieIntervention.findMany({
      where: { actif: true, metier: { actif: true } },
      orderBy: { code: 'asc' },
    });

    let clientConnu: Record<string, unknown> | null = null;
    if (client !== null) {
      const prochain = await bdd.rendezVous.findFirst({
        where: {
          client_id: client.id,
          entreprise_id: ctx.entreprise.id,
          statut: 'confirme',
          debut: { gte: ctx.maintenant.toJSDate() },
        },
        orderBy: { debut: 'asc' },
      });
      clientConnu = {
        nom: client.nom,
        prochain_rdv:
          prochain === null
            ? null
            : libelleOral({
                debut: DateTime.fromJSDate(prochain.debut, { zone: FUSEAU_HORAIRE }),
                fin: DateTime.fromJSDate(prochain.fin, { zone: FUSEAU_HORAIRE }),
              }),
      };
    }

    const accueil = messageAccueil(
      ctx.entreprise.raison_sociale,
      ctx.prenomArtisan,
      ctx.parametres?.message_accueil,
    );
    return {
      etat: 'ok',
      message_agent: accueil,
      donnees: {
        entreprise: { nom: ctx.entreprise.raison_sociale, prenom_artisan: ctx.prenomArtisan },
        metier: metier?.nom ?? null,
        categories: categories.map((c) => ({ code: c.code, nom: c.nom })),
        message_accueil: accueil,
        client_connu: clientConnu,
        numero_appelant_connu: appelant !== null,
        transfert_possible: transfertPossible(ctx) === 'ok',
      },
    };
  },
});

export const qualifierDemande = definirOutil({
  nom: 'qualifier_demande',
  schema: z.object({
    description: z.string().trim().min(1).max(2000),
    reponses: z.record(z.string(), z.string().max(500)).optional(),
  }),
  executer: async (ctx, args) => {
    const { bdd } = ctx.deps;
    const q = qualifier(args.description, args.reponses ?? {}, ctx.maintenant);

    if (q.etat === 'hors_sujet') {
      const metier =
        ctx.entreprise.metier_id === null
          ? null
          : await bdd.metier.findUnique({ where: { id: ctx.entreprise.metier_id } });
      return {
        etat: 'hors_sujet',
        message_agent:
          `Nous sommes une entreprise de ${metier?.nom.toLowerCase() ?? 'dépannage'}, ` +
          'je ne peux pas vous aider pour cela. Bonne journée.',
        donnees: {},
      };
    }

    const categorie =
      q.categorieCode === null
        ? null
        : await bdd.categorieIntervention.findUnique({ where: { code: q.categorieCode } });

    const donneesDemande = {
      categorie_id: categorie?.id ?? null,
      urgence: q.urgence,
      niveau_urgence: q.niveauUrgence,
      description: args.description,
      ...(q.etat === 'demarchage' ? { etiquette: 'demarchage' } : {}),
      ...(q.etat === 'danger_gaz' ? { statut: 'a_rappeler' as const } : {}),
    };
    const demande = await bdd.demande.upsert({
      where: { appel_id: ctx.appel.id },
      create: { entreprise_id: ctx.entreprise.id, appel_id: ctx.appel.id, ...donneesDemande },
      update: donneesDemande,
    });

    if (q.etat === 'danger_gaz') {
      // L'artisan est alerté tout de suite ; l'agent donne les consignes et ne prend PAS de RDV.
      await prevenirArtisans(ctx, {
        modele: 'alerte_gaz',
        contenu: smsAlerteUrgence({
          motif: 'gaz',
          categorie: null,
          telephoneClient: ctx.appel.numero_appelant,
          commune: demande.commune,
        }),
        cle: `alerte-gaz:${ctx.appel.id}`,
        demande_id: demande.id,
      });
      return {
        etat: 'danger_gaz',
        message_agent: `${q.consignes ?? ''} Je préviens ${ctx.prenomArtisan} immédiatement.`,
        donnees: {
          categorie_code: q.categorieCode,
          urgence: true,
          niveau_urgence: 'danger',
          consignes_securite: q.consignes,
          rendez_vous_autorise: false,
        },
      };
    }

    if (q.etat === 'demarchage') {
      return {
        etat: 'demarchage',
        message_agent: 'Je note votre message. Bonne journée.',
        donnees: { demande_id: demande.id },
      };
    }

    const questions = Array.isArray(categorie?.questions)
      ? categorie.questions.filter((x): x is string => typeof x === 'string')
      : [];
    const devisEnMessage =
      q.categorieCode === 'devis' && (ctx.parametres?.devis_en_message ?? true);

    return {
      etat: 'ok',
      message_agent:
        q.consignes ??
        (devisEnMessage
          ? `Pour un devis, je prends vos coordonnées et ${ctx.prenomArtisan} vous rappelle.`
          : 'C’est noté.'),
      donnees: {
        demande_id: demande.id,
        categorie_code: q.categorieCode,
        categorie_nom: categorie?.nom ?? null,
        urgence: q.urgence,
        niveau_urgence: q.niveauUrgence,
        questions_manquantes: args.reponses === undefined ? questions : [],
        consignes_securite: q.consignes,
        prise_de_message_conseillee: devisEnMessage,
      },
    };
  },
});

export const prendreMessage = definirOutil({
  nom: 'prendre_message',
  schema: z.object({
    client: z
      .object({
        nom: z.string().trim().max(120).optional(),
        telephone: z.string().trim().max(40).optional(),
      })
      .optional(),
    commune: z.string().trim().max(120).optional(),
    categorie_code: z.string().trim().max(60).optional(),
    urgence: z.boolean().optional(),
    message: z.string().trim().min(1).max(2000),
    rappel_souhaite: z.string().trim().max(200).optional(),
  }),
  executer: async (ctx, args) => {
    const { bdd } = ctx.deps;
    const saisi = args.client?.telephone;
    const telephone =
      saisi !== undefined && saisi !== '' ? normaliserTelephone(saisi) : ctx.appel.numero_appelant;
    if (telephone === null) {
      return {
        etat: saisi !== undefined && saisi !== '' ? 'telephone_invalide' : 'telephone_manquant',
        message_agent:
          'À quel numéro peut-on vous rappeler ? Je vous le relirai chiffre par chiffre.',
        donnees: {},
      };
    }

    const existante = await demandeDeLAppel(ctx);
    const client = await enregistrerClient(bdd, ctx.entreprise.id, telephone, {
      nom: args.client?.nom,
      commune: args.commune,
    });

    // L'urgence ne peut qu'augmenter : texte du message re-qualifié par le backend.
    const q = qualifier(args.message, {}, ctx.maintenant);
    const urgence = (existante?.urgence ?? false) || q.urgence || args.urgence === true;
    const categorieCode = args.categorie_code ?? q.categorieCode;
    const categorie =
      existante?.categorie_id !== null && existante?.categorie_id !== undefined
        ? null
        : categorieCode === null
          ? null
          : await bdd.categorieIntervention.findUnique({ where: { code: categorieCode } });

    const description =
      existante?.description !== null && existante?.description !== undefined
        ? existante.description === args.message
          ? existante.description
          : `${existante.description}\nMessage : ${args.message}`
        : args.message;

    const donnees = {
      client_id: client.id,
      statut: 'a_rappeler' as const,
      urgence,
      ...(urgence && existante?.niveau_urgence !== 'danger'
        ? { niveau_urgence: 'elevee' as const }
        : {}),
      description,
      ...(categorie === null ? {} : { categorie_id: categorie.id }),
      ...(args.commune === undefined ? {} : { commune: args.commune }),
      ...(args.rappel_souhaite === undefined ? {} : { rappel_souhaite: args.rappel_souhaite }),
      ...(q.etat === 'demarchage' ? { etiquette: 'demarchage' } : {}),
    };
    const demande = await bdd.demande.upsert({
      where: { appel_id: ctx.appel.id },
      create: { entreprise_id: ctx.entreprise.id, appel_id: ctx.appel.id, ...donnees },
      update: donnees,
    });

    if (urgence && demande.etiquette !== 'demarchage') {
      await prevenirArtisans(ctx, {
        modele: 'alerte_urgence',
        contenu: smsAlerteUrgence({
          motif: 'urgence',
          categorie: categorieCode,
          telephoneClient: telephone,
          commune: demande.commune,
        }),
        cle: `alerte-urgence:${ctx.appel.id}`,
        demande_id: demande.id,
      });
    }

    const delai = delaiRappelOral(ctx.maintenant, urgence);
    return {
      etat: 'ok',
      message_agent: `Je transmets votre message à ${ctx.prenomArtisan}, qui vous rappellera ${delai}.`,
      donnees: { demande_id: demande.id, delai_rappel_oral: delai },
    };
  },
});

export const transfererArtisan = definirOutil({
  nom: 'transferer_artisan',
  schema: z.object({ motif: z.enum(['urgence', 'demande_client', 'autre']).default('autre') }),
  executer: async (ctx, args) => {
    const etat = transfertPossible(ctx);
    if (etat !== 'ok') {
      return {
        etat,
        message_agent:
          `${ctx.prenomArtisan} n’est pas joignable directement pour l’instant. ` +
          'Je prends votre message et il vous rappellera.',
        donnees: {},
      };
    }
    const demande = await demandeDeLAppel(ctx);
    const categorie =
      demande?.categorie_id === null || demande?.categorie_id === undefined
        ? null
        : await ctx.deps.bdd.categorieIntervention.findUnique({
            where: { id: demande.categorie_id },
          });
    return {
      etat: 'ok',
      message_agent: `Je vous mets en relation avec ${ctx.prenomArtisan}, ne quittez pas.`,
      donnees: {
        numero_transfert: ctx.parametres?.numero_transfert ?? null,
        message_chuchote:
          `Appel transféré par votre assistant. Motif : ${args.motif}` +
          `${categorie === null ? '' : `, ${categorie.nom}`}` +
          `${demande?.urgence === true ? ', urgent' : ''}.`,
        delai_sans_reponse_s: 20,
      },
    };
  },
});
