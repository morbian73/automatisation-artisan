// Fin d'appel (tâches 1.08 et 1.09) : stockage de la transcription, résumé structuré,
// notification de l'artisan. Le résumé est construit à partir de ce que le BACKEND sait
// (demande, client, rendez-vous, outils appelés) : aucun LLM, donc rien d'inventé.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';
import { z } from 'zod';

import { artisansActifs, enregistrerClient, heureLocale } from '../agent/contexte.ts';
import { libelleOral } from '../calendrier/creneaux.ts';
import { normaliserTelephone } from '../commun/telephone.ts';
import type { Dependances } from '../dependances.ts';
import { emailResumeAppel, smsResumeAppel } from '../notifications/modeles.ts';
import { envoyerNotification } from '../notifications/service.ts';

export const schemaFinAppel = z.object({
  type: z.literal('fin_appel'),
  call_id: z.string().trim().min(1).max(200),
  numero_appele: z.string().trim().max(40).optional(),
  numero_appelant: z.string().trim().max(40).nullish(),
  duree_s: z.number().int().min(0).max(86_400).optional(),
  transcription: z
    .union([
      z.string().max(200_000),
      z.array(z.object({ role: z.string().max(20), texte: z.string().max(10_000) })).max(2000),
    ])
    .optional(),
  raison_fin: z
    .enum(['raccroche_client', 'termine_agent', 'silence', 'transfert', 'erreur'])
    .optional(),
  cout_eur: z.number().min(0).max(1000).optional(),
  /** Informations relevées par l'agent même si aucun outil n'a été appelé avec. */
  donnees_collectees: z
    .object({ nom: z.string().max(120).optional(), telephone: z.string().max(40).optional() })
    .optional(),
});
export type FinAppel = z.infer<typeof schemaFinAppel>;

export type Issue =
  | 'rdv'
  | 'mission'
  | 'message'
  | 'transfert'
  | 'abandon'
  | 'hors_sujet'
  | 'faux_appel'
  | 'erreur'
  | 'hors_zone';

export interface FaitsAppel {
  /** Couples (outil, état) dans l'ordre des appels. */
  outils: readonly { nom: string; etat: string | null }[];
  demandeExiste: boolean;
  transcriptionVide: boolean;
  raisonFin: FinAppel['raison_fin'];
}

/** Détermine l'issue de l'appel. Fonction PURE. */
export function determinerIssue(f: FaitsAppel): Issue {
  const a = (nom: string, etat: string): boolean =>
    f.outils.some((o) => o.nom === nom && o.etat === etat);

  if (a('reserver_creneau', 'confirme')) return 'rdv';
  if (a('chercher_partenaire', 'recherche_lancee')) return 'mission';
  if (a('prendre_message', 'ok') || a('annuler_rdv', 'trop_tard')) return 'message';
  if (a('qualifier_demande', 'danger_gaz')) return 'message';
  if (a('transferer_artisan', 'ok')) return 'transfert';
  // Dernière adresse vérifiée hors zone, et rien d'autre n'a abouti : fin polie, rien à rappeler.
  const zones = f.outils.filter((o) => o.nom === 'verifier_zone');
  if (zones.at(-1)?.etat === 'hors_zone') return 'hors_zone';
  if (a('qualifier_demande', 'hors_sujet') && !f.demandeExiste) return 'hors_sujet';
  if (a('qualifier_demande', 'demarchage')) return 'hors_sujet';
  if (!f.demandeExiste && (f.transcriptionVide || f.raisonFin === 'silence')) return 'faux_appel';
  if (f.raisonFin === 'erreur' || f.outils.some((o) => o.etat === 'erreur')) return 'erreur';
  return 'abandon';
}

function texteTranscription(t: FinAppel['transcription']): string | null {
  if (t === undefined) return null;
  if (typeof t === 'string') return t.trim() === '' ? null : t;
  if (t.length === 0) return null;
  return t.map((ligne) => `${ligne.role} : ${ligne.texte}`).join('\n');
}

export type ResultatFinAppel =
  { etat: 'traite' | 'deja_traite'; appel_id: string; issue: Issue } | { etat: 'appel_inconnu' };

export async function terminerAppel(deps: Dependances, p: FinAppel): Promise<ResultatFinAppel> {
  const { bdd } = deps;
  const maintenant = deps.horloge();

  let appel = await bdd.appel.findUnique({ where: { fournisseur_call_id: p.call_id } });
  if (appel === null) {
    // Appel terminé avant tout appel d'outil (silence, raccroché immédiat).
    const numeroAppele = normaliserTelephone(p.numero_appele);
    const numero =
      numeroAppele === null
        ? null
        : await bdd.numeroTelephone.findUnique({ where: { numero: numeroAppele } });
    if (numero === null || numeroAppele === null) return { etat: 'appel_inconnu' };
    // Deux notifications peuvent arriver avant que l'une d'elles ait créé l'appel.
    const [cree] = await bdd.appel.createManyAndReturn({
      data: {
        entreprise_id: numero.entreprise_id,
        fournisseur_call_id: p.call_id,
        numero_appele: numeroAppele,
        numero_appelant: normaliserTelephone(p.numero_appelant),
        debut: maintenant.minus({ seconds: p.duree_s ?? 0 }).toJSDate(),
      },
      skipDuplicates: true,
    });
    appel =
      cree ?? (await bdd.appel.findUniqueOrThrow({ where: { fournisseur_call_id: p.call_id } }));
  }
  if (appel.fin !== null && appel.issue !== null) {
    return { etat: 'deja_traite', appel_id: appel.id, issue: appel.issue };
  }

  const [outils, entreprise] = await Promise.all([
    bdd.appelOutil.findMany({ where: { appel_id: appel.id }, orderBy: { cree_le: 'asc' } }),
    bdd.entreprise.findUniqueOrThrow({ where: { id: appel.entreprise_id } }),
  ]);
  let demande = await bdd.demande.findUnique({ where: { appel_id: appel.id } });
  const transcription = texteTranscription(p.transcription);

  const issue = determinerIssue({
    outils: outils.map((o) => ({ nom: o.nom, etat: o.etat })),
    demandeExiste: demande !== null,
    transcriptionVide: transcription === null,
    raisonFin: p.raison_fin,
  });

  // Appel interrompu ou en erreur alors qu'une demande existe : on la garde « à rappeler ».
  const telephoneConnu =
    normaliserTelephone(p.donnees_collectees?.telephone) ?? appel.numero_appelant;
  if (
    demande !== null &&
    demande.statut === 'nouvelle' &&
    (issue === 'abandon' || issue === 'erreur' || issue === 'transfert')
  ) {
    let clientId = demande.client_id;
    if (clientId === null && telephoneConnu !== null) {
      const client = await enregistrerClient(bdd, entreprise.id, telephoneConnu, {
        nom: p.donnees_collectees?.nom,
      });
      clientId = client.id;
    }
    demande = await bdd.demande.update({
      where: { id: demande.id },
      data: {
        statut: 'a_rappeler',
        client_id: clientId,
        ...(issue === 'transfert' ? {} : { etiquette: demande.etiquette ?? 'appel_interrompu' }),
      },
    });
  }

  if (demande !== null && issue === 'hors_zone' && demande.statut === 'nouvelle') {
    demande = await bdd.demande.update({
      where: { id: demande.id },
      data: { statut: 'cloturee', etiquette: 'hors_zone' },
    });
  }

  const [client, categorie, rdv] = await Promise.all([
    demande?.client_id === null || demande?.client_id === undefined
      ? null
      : bdd.client.findUnique({ where: { id: demande.client_id } }),
    demande?.categorie_id === null || demande?.categorie_id === undefined
      ? null
      : bdd.categorieIntervention.findUnique({ where: { id: demande.categorie_id } }),
    demande === null
      ? null
      : bdd.rendezVous.findFirst({
          where: { demande_id: demande.id, statut: 'confirme' },
          orderBy: { cree_le: 'desc' },
        }),
  ]);
  const creneau =
    rdv === null
      ? null
      : libelleOral({
          debut: DateTime.fromJSDate(rdv.debut, { zone: FUSEAU_HORAIRE }),
          fin: DateTime.fromJSDate(rdv.fin, { zone: FUSEAU_HORAIRE }),
        });

  const resume = {
    issue,
    categorie_code: categorie?.code ?? null,
    categorie_nom: categorie?.nom ?? null,
    urgence: demande?.urgence ?? false,
    niveau_urgence: demande?.niveau_urgence ?? 'aucune',
    etiquette: demande?.etiquette ?? null,
    client: { nom: client?.nom ?? null, telephone: client?.telephone ?? telephoneConnu },
    adresse: demande?.adresse ?? null,
    commune: demande?.commune ?? client?.commune ?? null,
    description: demande?.description ?? null,
    rendez_vous:
      rdv === null
        ? null
        : {
            id: rdv.id,
            debut: rdv.debut.toISOString(),
            fin: rdv.fin.toISOString(),
            libelle: creneau,
          },
    demande_id: demande?.id ?? null,
    outils: outils.map((o) => ({ nom: o.nom, etat: o.etat })),
  };

  const debut = DateTime.fromJSDate(appel.debut, { zone: FUSEAU_HORAIRE });
  await bdd.appel.update({
    where: { id: appel.id },
    data: {
      fin: maintenant.toJSDate(),
      duree_s: p.duree_s ?? Math.max(0, Math.round(maintenant.diff(debut, 'seconds').seconds)),
      issue,
      transcription,
      resume,
      ...(p.cout_eur === undefined ? {} : { cout_eur: p.cout_eur }),
    },
  });

  // Notification de l'artisan : rien pour un faux appel ou un hors-sujet ;
  // e-mail seulement (pas de SMS) pour un démarchage ou une adresse hors zone.
  const demarchage = demande?.etiquette === 'demarchage';
  if (issue !== 'faux_appel' && (issue !== 'hors_sujet' || demarchage)) {
    const pourArtisan = {
      heure: heureLocale(debut),
      urgence: resume.urgence,
      categorie: demarchage ? 'démarchage commercial' : resume.categorie_nom,
      nomClient: resume.client.nom,
      telephoneClient: resume.client.telephone,
      commune: resume.commune,
      issue,
      rendezVous: creneau,
      description: resume.description,
    };
    const artisans = await artisansActifs(bdd, entreprise.id);
    if (!demarchage && issue !== 'hors_zone') {
      for (const artisan of artisans) {
        await envoyerNotification(deps, {
          entreprise_id: entreprise.id,
          canal: 'sms',
          destinataire: artisan.telephone_mobile,
          modele: 'resume_appel',
          contenu: smsResumeAppel(pourArtisan),
          cle_idempotence: `resume-appel:${appel.id}:sms:${artisan.id}`,
          appel_id: appel.id,
          demande_id: demande?.id,
          maintenant,
        });
      }
    }
    const destinataireEmail =
      entreprise.email_contact ?? artisans.find((x) => x.email !== null)?.email;
    if (destinataireEmail !== null && destinataireEmail !== undefined) {
      const email = emailResumeAppel(pourArtisan);
      await envoyerNotification(deps, {
        entreprise_id: entreprise.id,
        canal: 'email',
        destinataire: destinataireEmail,
        modele: 'resume_appel',
        sujet: email.sujet,
        contenu: email.texte,
        cle_idempotence: `resume-appel:${appel.id}:email`,
        appel_id: appel.id,
        demande_id: demande?.id,
        maintenant,
      });
    }
  }

  return { etat: 'traite', appel_id: appel.id, issue };
}
