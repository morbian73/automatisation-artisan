// API du tableau de bord (docs/API.md §3). Toutes les routes exigent une session et sont
// filtrées par l'entreprise de l'utilisateur connecté : on ne lit ni ne modifie jamais les
// données d'une autre entreprise (CLAUDE.md, règle 9).
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { DateTime } from 'luxon';
import { z } from 'zod';

import { messageAccueil } from '../agent/outils/appel.ts';
import { normaliserTelephone } from '../commun/telephone.ts';
import { exigerSession, utilisateurDe } from '../comptes/routes.ts';
import { inviteBySms } from '../comptes/invitations.ts';
import type { Dependances } from '../dependances.ts';
import {
  changerSuspension,
  declarerIntervention,
  inviterPartenaire,
  marquerCommissionPayee,
  modifierPartenariat,
  repondreInvitation,
} from '../dispatch/partenariats.ts';
import { masquerTelephonesDansTexte } from '../securite/masquage.ts';

const uuid = z.object({ id: z.uuid() });
const heure = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'format HH:mm attendu');
const PAR_PAGE = 20;

const CODES: Record<string, number> = {
  introuvable: 404,
  transition_interdite: 409,
  deja_partenaire: 409,
  sms_indisponible: 503,
  invitation_indisponible: 409,
  commission_deja_payee: 409,
};

/** Convertit un résultat métier `{ ok, valeur | raison }` en réponse HTTP. */
function repondre<T>(
  reponse: FastifyReply,
  resultat: { ok: true; valeur: T } | { ok: false; raison: string },
): FastifyReply {
  if (resultat.ok) return reponse.send(resultat.valeur);
  return reponse.code(CODES[resultat.raison] ?? 422).send({ etat: resultat.raison });
}

function invalide(reponse: FastifyReply, erreur: z.ZodError): FastifyReply {
  return reponse.code(400).send({
    etat: 'requete_invalide',
    erreurs: erreur.issues.map((i) => `${i.path.join('.')} : ${i.message}`),
  });
}

export function enregistrerRoutesTableau(app: FastifyInstance, deps: Dependances): void {
  const { bdd } = deps;
  const protege = { preHandler: exigerSession(deps) };

  // ───────────── Synthèse ─────────────
  app.get('/tableau-de-bord', protege, async (requete) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const maintenant = deps.horloge();
    const semaine = maintenant.minus({ days: 7 }).toJSDate();
    const [appels, urgents, aRappeler, rdv, missions, commissionsDues] = await Promise.all([
      bdd.appel.count({ where: { entreprise_id: moi, debut: { gte: semaine } } }),
      bdd.demande.count({ where: { entreprise_id: moi, statut: 'a_rappeler', urgence: true } }),
      bdd.demande.count({ where: { entreprise_id: moi, statut: 'a_rappeler' } }),
      bdd.rendezVous.count({
        where: { entreprise_id: moi, statut: 'confirme', debut: { gte: maintenant.toJSDate() } },
      }),
      bdd.mission.count({
        where: { entreprise_id: moi, statut: { in: ['recherche', 'proposee'] } },
      }),
      bdd.commission.count({ where: { apporteur_id: moi, statut: 'due' } }),
    ]);
    return {
      appels_7_jours: appels,
      demandes_a_rappeler: aRappeler,
      dont_urgentes: urgents,
      rendez_vous_a_venir: rdv,
      missions_en_cours: missions,
      commissions_a_recevoir: commissionsDues,
    };
  });

  // ───────────── Entreprise et assistant ─────────────
  app.get('/entreprise', protege, async (requete) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const e = await bdd.entreprise.findUniqueOrThrow({
      where: { id: moi },
      include: {
        metier: true,
        parametres: true,
        numeros: true,
        artisans: {
          where: { supprime_le: null },
          include: { horaires: { orderBy: [{ jour: 'asc' }, { debut: 'asc' }] }, zones: true },
        },
      },
    });
    const prenom = e.artisans[0]?.prenom ?? 'l’artisan';
    return {
      raison_sociale: e.raison_sociale,
      siret: e.siret,
      metier: e.metier?.nom ?? null,
      numeros: e.numeros.map((n) => n.numero),
      assistant: e.parametres,
      accueil_effectif: messageAccueil(e.raison_sociale, prenom, e.parametres?.message_accueil),
      artisans: e.artisans.map((a) => ({
        id: a.id,
        prenom: a.prenom,
        nom: a.nom,
        accepte_missions: a.accepte_missions,
        accepte_urgences: a.accepte_urgences,
        accepte_weekend: a.accepte_weekend,
        horaires: a.horaires.map((h) => ({ jour: h.jour, debut: h.debut, fin: h.fin })),
        zones: a.zones.map((z2) => ({ communes: z2.communes, rayon_km: z2.rayon_km })),
      })),
    };
  });

  const schemaAssistant = z
    .object({
      assistant_actif: z.boolean(),
      message_accueil: z.string().trim().max(600).nullable(),
      numero_transfert: z.string().trim().max(40).nullable(),
      transfert_actif: z.boolean(),
      transfert_debut: heure,
      transfert_fin: heure,
      partenaires_actifs: z.boolean(),
      rappels_actifs: z.boolean(),
      devis_en_message: z.boolean(),
    })
    .partial()
    .strict();

  app.patch('/entreprise/assistant', protege, async (requete, reponse) => {
    const u = utilisateurDe(requete);
    const corps = schemaAssistant.safeParse(requete.body);
    if (!corps.success) return invalide(reponse, corps.error);
    const modifs = { ...corps.data };
    if (typeof modifs.numero_transfert === 'string') {
      const numero = normaliserTelephone(modifs.numero_transfert);
      if (numero === null) return reponse.code(400).send({ etat: 'telephone_invalide' });
      modifs.numero_transfert = numero;
    }
    const donnees = Object.fromEntries(Object.entries(modifs).filter(([, v]) => v !== undefined));
    const parametres = await bdd.parametresAssistant.upsert({
      where: { entreprise_id: u.entreprise_id },
      create: { entreprise_id: u.entreprise_id, ...donnees },
      update: donnees,
    });
    await bdd.journalAudit.create({
      data: {
        entreprise_id: u.entreprise_id,
        utilisateur_id: u.id,
        action: 'parametres_assistant',
        details: { champs: Object.keys(donnees) },
      },
    });
    return parametres;
  });

  const schemaHoraires = z
    .array(z.object({ jour: z.number().int().min(1).max(7), debut: heure, fin: heure }).strict())
    .max(28)
    .refine((plages) => plages.every((p) => p.fin > p.debut), 'la fin doit être après le début');

  app.put('/artisans/:id/horaires', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const params = uuid.safeParse(requete.params);
    const corps = schemaHoraires.safeParse(requete.body);
    if (!params.success) return reponse.code(404).send({ etat: 'introuvable' });
    if (!corps.success) return invalide(reponse, corps.error);
    const artisan = await bdd.artisan.findFirst({
      where: { id: params.data.id, entreprise_id: moi },
    });
    if (artisan === null) return reponse.code(404).send({ etat: 'introuvable' });
    await bdd.$transaction([
      bdd.horaireTravail.deleteMany({ where: { artisan_id: artisan.id } }),
      bdd.horaireTravail.createMany({
        data: corps.data.map((p) => ({ artisan_id: artisan.id, ...p })),
      }),
    ]);
    return { etat: 'ok', horaires: corps.data };
  });

  app.post('/artisans/:id/indisponibilites', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const params = uuid.safeParse(requete.params);
    const corps = z
      .object({
        debut: z.iso.datetime({ offset: true }),
        fin: z.iso.datetime({ offset: true }),
        motif: z.string().trim().max(120).optional(),
      })
      .strict()
      .safeParse(requete.body);
    if (!params.success) return reponse.code(404).send({ etat: 'introuvable' });
    if (!corps.success) return invalide(reponse, corps.error);
    const debut = DateTime.fromISO(corps.data.debut);
    const fin = DateTime.fromISO(corps.data.fin);
    if (fin.toMillis() <= debut.toMillis())
      return reponse.code(400).send({ etat: 'dates_invalides' });
    const artisan = await bdd.artisan.findFirst({
      where: { id: params.data.id, entreprise_id: moi },
    });
    if (artisan === null) return reponse.code(404).send({ etat: 'introuvable' });
    return bdd.indisponibilite.create({
      data: {
        artisan_id: artisan.id,
        debut: debut.toJSDate(),
        fin: fin.toJSDate(),
        motif: corps.data.motif ?? null,
      },
    });
  });

  app.delete('/indisponibilites/:id', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const params = uuid.safeParse(requete.params);
    const supprimees = params.success
      ? await bdd.indisponibilite.deleteMany({
          where: { id: params.data.id, artisan: { entreprise_id: moi } },
        })
      : { count: 0 };
    return supprimees.count === 1
      ? { etat: 'ok' }
      : reponse.code(404).send({ etat: 'introuvable' });
  });

  // ───────────── Appels ─────────────
  app.get('/appels', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const filtres = z
      .object({
        issue: z
          .enum([
            'rdv',
            'mission',
            'message',
            'transfert',
            'abandon',
            'hors_sujet',
            'faux_appel',
            'erreur',
            'hors_zone',
          ])
          .optional(),
        urgence: z.enum(['true', 'false']).optional(),
        page: z.coerce.number().int().min(1).max(10_000).default(1),
      })
      .safeParse(requete.query);
    if (!filtres.success) return invalide(reponse, filtres.error);
    const f = filtres.data;
    const where = {
      entreprise_id: moi,
      ...(f.issue === undefined ? {} : { issue: f.issue }),
      ...(f.urgence === undefined ? {} : { demande: { urgence: f.urgence === 'true' } }),
    };
    const [total, appels] = await Promise.all([
      bdd.appel.count({ where }),
      bdd.appel.findMany({
        where,
        orderBy: { debut: 'desc' },
        skip: (f.page - 1) * PAR_PAGE,
        take: PAR_PAGE,
        select: {
          id: true,
          debut: true,
          duree_s: true,
          issue: true,
          numero_appelant: true,
          resume: true,
        },
      }),
    ]);
    return { total, page: f.page, par_page: PAR_PAGE, appels };
  });

  app.get('/appels/:id', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const params = uuid.safeParse(requete.params);
    const appel = params.success
      ? await bdd.appel.findFirst({
          where: { id: params.data.id, entreprise_id: moi },
          include: {
            outils: {
              orderBy: { cree_le: 'asc' },
              select: { nom: true, etat: true, latence_ms: true },
            },
          },
        })
      : null;
    if (appel === null) return reponse.code(404).send({ etat: 'introuvable' });
    return appel;
  });

  // ───────────── Demandes ─────────────
  app.get('/demandes', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const filtres = z
      .object({
        statut: z.enum(['nouvelle', 'rdv_pris', 'transmise', 'a_rappeler', 'cloturee']).optional(),
      })
      .safeParse(requete.query);
    if (!filtres.success) return invalide(reponse, filtres.error);
    return bdd.demande.findMany({
      where: {
        entreprise_id: moi,
        ...(filtres.data.statut === undefined ? {} : { statut: filtres.data.statut }),
      },
      orderBy: [{ urgence: 'desc' }, { cree_le: 'desc' }],
      take: 100,
      include: {
        client: { select: { nom: true, telephone: true } },
        categorie: { select: { code: true, nom: true } },
      },
    });
  });

  app.patch('/demandes/:id', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const params = uuid.safeParse(requete.params);
    const corps = z
      .object({ traitee: z.boolean().optional(), notes: z.string().trim().max(2000).optional() })
      .strict()
      .safeParse(requete.body);
    if (!corps.success) return invalide(reponse, corps.error);
    const demande = params.success
      ? await bdd.demande.findFirst({ where: { id: params.data.id, entreprise_id: moi } })
      : null;
    if (demande === null) return reponse.code(404).send({ etat: 'introuvable' });
    return bdd.demande.update({
      where: { id: demande.id },
      data: {
        ...(corps.data.notes === undefined ? {} : { notes: corps.data.notes }),
        ...(corps.data.traitee === true
          ? { statut: 'cloturee' as const, traitee_le: deps.horloge().toJSDate() }
          : {}),
        ...(corps.data.traitee === false
          ? { statut: 'a_rappeler' as const, traitee_le: null }
          : {}),
      },
    });
  });

  // ───────────── Rendez-vous ─────────────
  app.get('/rendez-vous', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const filtres = z
      .object({ du: z.iso.date().optional(), au: z.iso.date().optional() })
      .safeParse(requete.query);
    if (!filtres.success) return invalide(reponse, filtres.error);
    const maintenant = deps.horloge();
    const du =
      filtres.data.du === undefined
        ? maintenant.startOf('day')
        : DateTime.fromISO(filtres.data.du, { zone: FUSEAU_HORAIRE }).startOf('day');
    const au =
      filtres.data.au === undefined
        ? du.plus({ days: 14 })
        : DateTime.fromISO(filtres.data.au, { zone: FUSEAU_HORAIRE }).endOf('day');
    return bdd.rendezVous.findMany({
      where: { entreprise_id: moi, debut: { gte: du.toJSDate(), lte: au.toJSDate() } },
      orderBy: { debut: 'asc' },
      include: {
        artisan: { select: { prenom: true } },
        client: { select: { nom: true, telephone: true } },
        demande: {
          select: { description: true, urgence: true, categorie: { select: { nom: true } } },
        },
        mission: { select: { id: true, statut: true } },
        intervention: true,
      },
    });
  });

  app.post('/rendez-vous/:id/intervention', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const params = uuid.safeParse(requete.params);
    const corps = z
      .object({
        statut: z.enum(['realisee', 'non_realisee']),
        montant_ht: z.union([z.number(), z.string().max(20)]).optional(),
        paye: z.boolean().optional(),
      })
      .strict()
      .safeParse(requete.body);
    if (!params.success) return reponse.code(404).send({ etat: 'introuvable' });
    if (!corps.success) return invalide(reponse, corps.error);
    return repondre(reponse, await declarerIntervention(deps, moi, params.data.id, corps.data));
  });

  // ───────────── Partenaires, missions, commissions ─────────────
  app.get('/partenariats', protege, async (requete) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const liste = await bdd.partenariat.findMany({
      where: { OR: [{ apporteur_id: moi }, { partenaire_id: moi }] },
      include: {
        apporteur: { select: { raison_sociale: true } },
        partenaire: { select: { raison_sociale: true } },
      },
      orderBy: [{ priorite: 'asc' }, { invite_le: 'asc' }],
    });
    return liste.map((p) => ({
      id: p.id,
      // « apporteur » : je lui transmets des missions ; « partenaire » : il m'en transmet.
      mon_role: p.apporteur_id === moi ? 'apporteur' : 'partenaire',
      autre_entreprise:
        p.apporteur_id === moi ? p.partenaire.raison_sociale : p.apporteur.raison_sociale,
      taux_commission: p.taux_commission.toString(),
      priorite: p.priorite,
      statut: p.statut,
      bloque: p.apporteur_id === moi ? p.bloque : undefined,
    }));
  });

  app.post('/partenariats/invitations', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const corps = z
      .object({
        contact: z.string().trim().min(3).max(254),
        taux_commission: z.number().min(0).max(50).multipleOf(0.01),
        priorite: z.number().int().min(1).max(5).optional(),
      })
      .strict()
      .safeParse(requete.body);
    if (!corps.success) return invalide(reponse, corps.error);
    const result = await inviterPartenaire(bdd, moi, corps.data);
    if (!result.ok && result.raison === 'entreprise_inconnue') {
      return repondre(reponse, await inviteBySms(deps, moi, corps.data));
    }
    return repondre(reponse, result);
  });

  app.post<{ Params: { id: string; action: string } }>(
    '/partenariats/:id/:action',
    protege,
    async (requete, reponse) => {
      const moi = utilisateurDe(requete).entreprise_id;
      const params = z
        .object({ id: z.uuid(), action: z.enum(['accepter', 'refuser', 'suspendre', 'reprendre']) })
        .safeParse(requete.params);
      if (!params.success) return reponse.code(404).send({ etat: 'introuvable' });
      const { id, action } = params.data;
      const resultat =
        action === 'accepter' || action === 'refuser'
          ? await repondreInvitation(deps, moi, id, action)
          : await changerSuspension(bdd, moi, id, action);
      return repondre(reponse, resultat);
    },
  );

  app.patch('/partenariats/:id', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const params = uuid.safeParse(requete.params);
    const corps = z
      .object({
        priorite: z.number().int().min(1).max(5).optional(),
        bloque: z.boolean().optional(),
        taux_commission: z.number().min(0).max(50).optional(),
      })
      .strict()
      .safeParse(requete.body);
    if (!params.success) return reponse.code(404).send({ etat: 'introuvable' });
    if (!corps.success) return invalide(reponse, corps.error);
    return repondre(reponse, await modifierPartenariat(bdd, moi, params.data.id, corps.data));
  });

  app.get('/missions', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const filtres = z
      .object({ sens: z.enum(['donnees', 'recues']).default('donnees') })
      .safeParse(requete.query);
    if (!filtres.success) return invalide(reponse, filtres.error);

    if (filtres.data.sens === 'donnees') {
      const missions = await bdd.mission.findMany({
        where: { entreprise_id: moi },
        orderBy: { lancee_le: 'desc' },
        take: 100,
        include: {
          categorie: { select: { nom: true } },
          demande: {
            select: { commune: true, client: { select: { nom: true, telephone: true } } },
          },
          partenariat: { select: { partenaire: { select: { raison_sociale: true } } } },
          rendez_vous: { select: { debut: true, fin: true } },
          commission: { select: { statut: true, taux: true, montant_eur: true } },
        },
      });
      return missions.map((m) => ({
        id: m.id,
        statut: m.statut,
        urgence: m.urgence,
        lancee_le: m.lancee_le,
        categorie: m.categorie.nom,
        commune: m.demande.commune,
        client: m.demande.client,
        partenaire: m.partenariat?.partenaire.raison_sociale ?? null,
        rendez_vous: m.rendez_vous,
        commission: m.commission,
      }));
    }

    // Missions reçues : coordonnées du client visibles seulement après acceptation.
    const sollicitations = await bdd.sollicitation.findMany({
      where: { entreprise_partenaire_id: moi },
      orderBy: { cree_le: 'desc' },
      take: 100,
      include: {
        mission: {
          include: {
            categorie: { select: { nom: true } },
            entreprise: { select: { raison_sociale: true } },
            demande: { include: { client: { select: { nom: true, telephone: true } } } },
            commission: { select: { statut: true, taux: true, montant_eur: true } },
          },
        },
      },
    });
    return sollicitations.map((s) => {
      const acceptee = s.reponse === 'acceptee';
      const d = s.mission.demande;
      return {
        id: s.mission_id,
        reponse: s.reponse,
        statut_mission: acceptee ? s.mission.statut : null,
        apporteur: s.mission.entreprise.raison_sociale,
        categorie: s.mission.categorie.nom,
        commune: d.commune,
        creneau: { debut: s.creneau_debut, fin: s.creneau_fin },
        description: d.description === null ? null : masquerTelephonesDansTexte(d.description),
        client: acceptee ? d.client : null,
        adresse: acceptee ? d.adresse : null,
        rendez_vous_id: acceptee ? s.mission.rendez_vous_id : null,
        commission: acceptee ? s.mission.commission : null,
      };
    });
  });

  app.get('/commissions', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const filtres = z
      .object({ statut: z.enum(['prevue', 'due', 'payee', 'annulee']).optional() })
      .safeParse(requete.query);
    if (!filtres.success) return invalide(reponse, filtres.error);
    const commissions = await bdd.commission.findMany({
      where: {
        OR: [{ apporteur_id: moi }, { partenaire_id: moi }],
        ...(filtres.data.statut === undefined ? {} : { statut: filtres.data.statut }),
      },
      orderBy: { cree_le: 'desc' },
      take: 200,
      include: { mission: { select: { categorie: { select: { nom: true } }, lancee_le: true } } },
    });
    const noms = new Map(
      (
        await bdd.entreprise.findMany({
          where: { id: { in: commissions.flatMap((c) => [c.apporteur_id, c.partenaire_id]) } },
          select: { id: true, raison_sociale: true },
        })
      ).map((e) => [e.id, e.raison_sociale]),
    );
    return commissions.map((c) => ({
      id: c.id,
      // « a_recevoir » : je suis l'apporteur ; « a_verser » : je suis le partenaire.
      sens: c.apporteur_id === moi ? 'a_recevoir' : 'a_verser',
      autre_entreprise: noms.get(c.apporteur_id === moi ? c.partenaire_id : c.apporteur_id) ?? null,
      categorie: c.mission.categorie.nom,
      date_mission: c.mission.lancee_le,
      taux: c.taux.toString(),
      montant_ht_eur: c.montant_ht_eur?.toString() ?? null,
      montant_eur: c.montant_eur?.toString() ?? null,
      statut: c.statut,
    }));
  });

  app.patch('/commissions/:id', protege, async (requete, reponse) => {
    const moi = utilisateurDe(requete).entreprise_id;
    const params = uuid.safeParse(requete.params);
    const corps = z
      .object({ statut: z.literal('payee') })
      .strict()
      .safeParse(requete.body);
    if (!params.success) return reponse.code(404).send({ etat: 'introuvable' });
    if (!corps.success) return invalide(reponse, corps.error);
    return repondre(reponse, await marquerCommissionPayee(deps, moi, params.data.id));
  });

  // ───────────── Administration de la plateforme ─────────────
  const admin = {
    preHandler: [
      exigerSession(deps),
      async (
        requete: Parameters<typeof utilisateurDe>[0],
        reponse: FastifyReply,
      ): Promise<void> => {
        if (utilisateurDe(requete).role !== 'admin_plateforme') {
          await reponse.code(403).send({ etat: 'interdit' });
        }
      },
    ],
  };

  app.get('/admin/appels', admin, async () =>
    bdd.appel.findMany({
      where: { issue: 'erreur' },
      orderBy: { debut: 'desc' },
      take: 100,
      select: { id: true, entreprise_id: true, debut: true, duree_s: true, issue: true },
    }),
  );

  app.get('/admin/entreprises', admin, async () => {
    const depuis = deps.horloge().minus({ days: 30 }).toJSDate();
    const entreprises = await bdd.entreprise.findMany({
      where: { supprime_le: null },
      orderBy: { raison_sociale: 'asc' },
      select: { id: true, raison_sociale: true, offre: true, actif: true },
    });
    const couts = await bdd.appel.groupBy({
      by: ['entreprise_id'],
      where: { debut: { gte: depuis } },
      _count: { _all: true },
      _sum: { cout_eur: true, duree_s: true },
    });
    return entreprises.map((e) => {
      const c = couts.find((x) => x.entreprise_id === e.id);
      return {
        ...e,
        appels_30_jours: c?._count._all ?? 0,
        minutes_30_jours: Math.round((c?._sum.duree_s ?? 0) / 60),
        cout_voix_30_jours_eur: c?._sum.cout_eur?.toString() ?? '0',
      };
    });
  });
}
