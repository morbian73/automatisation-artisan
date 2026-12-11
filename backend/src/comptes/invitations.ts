// Inscription privée par SMS, exclusivement sur les fournisseurs de développement.
import { randomInt, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { estMobileFrancais, normaliserTelephone } from '../commun/telephone.ts';
import type { Dependances } from '../dependances.ts';
import type { Invitation } from '../dispatch/partenariats.ts';
import type { Prisma } from '../generated/prisma/client.ts';
import { envoyerNotification, tronquer } from '../notifications/service.ts';
import { genererJetonAleatoire, hacherJeton, secretsEgaux } from '../securite/jetons.ts';
import { masquerTelephone } from '../securite/masquage.ts';
import { cookieDeSession, DUREE_SESSION_JOURS, Limiteur } from './auth.ts';
import { exigerSession, utilisateurDe } from './routes.ts';

export function registrationEnabled(deps: Dependances) {
  return (
    ['development', 'test'].includes(deps.config.NODE_ENV) &&
    deps.sms.nom === 'faux' &&
    deps.email.nom === 'faux' &&
    deps.config.CALENDRIER_FOURNISSEUR === 'faux'
  );
}

async function lockMobile(tx: Prisma.TransactionClient, mobile: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${mobile}, 42))`;
}
async function knownMobile(tx: Prisma.TransactionClient, mobile: string) {
  return tx.entreprise.findFirst({
    where: {
      OR: [
        { telephone_contact: mobile },
        { artisans: { some: { telephone_mobile: mobile } } },
        { numeros: { some: { numero: mobile } } },
      ],
    },
    select: { id: true },
  });
}

export async function inviteBySms(deps: Dependances, sender: string, input: Invitation) {
  const mobile = normaliserTelephone(input.contact);
  if (!mobile || !estMobileFrancais(mobile) || !registrationEnabled(deps))
    return { ok: false, raison: 'entreprise_inconnue' } as const;
  const now = deps.horloge();
  const token = genererJetonAleatoire();
  const hash = hacherJeton(token);
  const created = await deps.bdd.$transaction(async (tx) => {
    await lockMobile(tx, mobile);
    const company = await tx.entreprise.findFirst({
      where: { id: sender, actif: true, supprime_le: null },
      select: { raison_sociale: true },
    });
    if (!company || (await knownMobile(tx, mobile))) return null;
    const where = { apporteur_id: sender, mobile };
    const current = await tx.invitationInscription.findUnique({
      where: { apporteur_id_mobile: where },
    });
    if (
      current &&
      ['envoi', 'envoyee'].includes(current.statut) &&
      current.expire_le > now.toJSDate()
    )
      return null;
    if (current) await tx.invitationInscription.delete({ where: { id: current.id } });
    const row = await tx.invitationInscription.create({
      data: {
        ...where,
        taux_commission: input.taux_commission,
        priorite: input.priorite ?? 3,
        jeton_hash: hash,
        cree_le: now.toJSDate(),
        expire_le: now.plus({ hours: 72 }).toJSDate(),
      },
    });
    return { row, name: company.raison_sociale };
  });
  if (!created) return { ok: false, raison: 'invitation_indisponible' } as const;
  const link = deps.config.API_URL.replace(/\/$/, '') + '/app#invitation=' + token;
  const { id, expire_le } = created.row;
  const result = await envoyerNotification(deps, {
    entreprise_id: sender,
    canal: 'sms',
    destinataire: mobile,
    modele: 'invitation_inscription',
    contenu:
      tronquer(created.name.replace(/\s+/g, ' '), 60) +
      ' vous invite comme partenaire. Commission de ' +
      String(input.taux_commission) +
      ' % HT. Lien privé valable 72 h : ' +
      link,
    cle_idempotence: 'inscription:' + id,
    maintenant: now,
  });
  const sent = result === 'envoyee';
  await deps.bdd.invitationInscription.update({
    where: { id },
    data: { statut: sent ? 'envoyee' : 'echec' },
  });
  if (!sent) return { ok: false, raison: 'sms_indisponible' } as const;
  return { ok: true, valeur: { id, statut: 'sms_envoye', expire_le } } as const;
}

const towns = { '73065': 'Chambéry', '73008': 'Aix-les-Bains', '74010': 'Annecy' };
const tokenSchema = z.object({ jeton: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
const emailSchema = tokenSchema.extend({ email: z.email().max(254).toLowerCase() });
const name = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\p{Cc}]+$/u);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const profile = emailSchema
  .extend({
    code: z.string().regex(/^\d{6}$/),
    raison_sociale: name,
    prenom: name,
    nom: name,
    communes: z
      .array(z.enum(['73065', '73008', '74010']))
      .min(1)
      .max(3),
    categories: z.array(z.string().min(1).max(50)).min(1).max(15),
    jours: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    debut: time,
    fin: time,
    urgences: z.boolean(),
    accepte: z.literal(true),
  })
  .strict()
  .refine((p) => p.debut < p.fin);
const codeHash = (token: string, email: string, code: string) =>
  hacherJeton(JSON.stringify([token, email, code]));
const active = (jeton: string, now: Date) => ({
  jeton_hash: hacherJeton(jeton),
  statut: 'envoyee',
  expire_le: { gt: now },
  apporteur: { actif: true, supprime_le: null },
});
const categoriesAvailable = { actif: true, metier: { actif: true } };

async function registerPartner(deps: Dependances, p: z.infer<typeof profile>) {
  const now = deps.horloge();
  return deps.bdd.$transaction(async (tx) => {
    const hash = hacherJeton(p.jeton);
    await tx.$queryRaw`SELECT id FROM invitations_inscription WHERE jeton_hash = ${hash} FOR UPDATE`;
    const invite = await tx.invitationInscription.findFirst({
      where: active(p.jeton, now.toJSDate()),
    });
    if (!invite) return { error: 'lien_invalide' } as const;
    if (
      !invite.code_hash ||
      !invite.code_expire_le ||
      invite.code_expire_le <= now.toJSDate() ||
      invite.essais >= 5
    )
      return { error: 'code_expire' } as const;
    if (!secretsEgaux(codeHash(p.jeton, p.email, p.code), invite.code_hash)) {
      await tx.invitationInscription.update({
        where: { id: invite.id },
        data: { essais: { increment: 1 } },
      });
      return { error: 'code_incorrect' } as const;
    }
    const categories = await tx.categorieIntervention.findMany({
      where: { ...categoriesAvailable, code: { in: p.categories } },
      orderBy: { code: 'asc' },
    });
    const first = categories[0];
    if (!first || categories.length !== p.categories.length)
      return { error: 'prestations_invalides' } as const;
    await lockMobile(tx, invite.mobile);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${p.email}, 43))`;
    if (
      (await knownMobile(tx, invite.mobile)) ||
      (await tx.utilisateur.findUnique({ where: { email: p.email } })) ||
      (await tx.entreprise.findFirst({
        where: { email_contact: { equals: p.email, mode: 'insensitive' } },
      }))
    )
      return { error: 'compte_existant' } as const;

    const days = [...new Set(p.jours)];
    const company = await tx.entreprise.create({
      data: {
        raison_sociale: p.raison_sociale,
        email_contact: p.email,
        telephone_contact: invite.mobile,
        metier_id: first.metier_id,
        parametres: { create: {} },
        artisans: {
          create: {
            prenom: p.prenom,
            nom: p.nom,
            telephone_mobile: invite.mobile,
            email: p.email,
            accepte_missions: true,
            accepte_urgences: p.urgences,
            accepte_weekend: days.some((d) => d > 5),
            zones: { create: { communes: [...new Set(p.communes)] } },
            horaires: { create: days.map((jour) => ({ jour, debut: p.debut, fin: p.fin })) },
            categories: { create: categories.map((c) => ({ categorie_id: c.id })) },
            connexion: { create: { fournisseur: 'faux' } },
          },
        },
      },
    });
    const sessionToken = genererJetonAleatoire();
    const owner = await tx.utilisateur.create({
      data: {
        entreprise_id: company.id,
        email: p.email,
        nom: p.prenom + ' ' + p.nom,
        role: 'proprietaire',
        derniere_connexion_le: now.toJSDate(),
      },
    });
    await tx.session.create({
      data: {
        utilisateur_id: owner.id,
        jeton_hash: hacherJeton(sessionToken),
        expire_le: now.plus({ days: DUREE_SESSION_JOURS }).toJSDate(),
      },
    });
    await tx.partenariat.create({
      data: {
        apporteur_id: invite.apporteur_id,
        partenaire_id: company.id,
        taux_commission: invite.taux_commission,
        priorite: invite.priorite,
        statut: 'actif',
        invite_le: invite.cree_le,
        accepte_le: now.toJSDate(),
      },
    });
    await tx.invitationInscription.update({
      where: { id: invite.id },
      data: { statut: 'acceptee', code_hash: null, code_expire_le: null },
    });
    await tx.journalAudit.create({
      data: {
        entreprise_id: company.id,
        utilisateur_id: owner.id,
        action: 'inscription_partenaire',
        details: { invitation_id: invite.id },
      },
    });
    return { sessionToken } as const;
  });
}

export function registerInvitations(app: FastifyInstance, deps: Dependances) {
  if (!registrationEnabled(deps)) return;
  const { bdd } = deps;
  const guard = { preHandler: exigerSession(deps) };
  app.get('/partenariats/invitations-sms', guard, async (req) => {
    const rows = await bdd.invitationInscription.findMany({
      where: { apporteur_id: utilisateurDe(req).entreprise_id, statut: { not: 'acceptee' } },
      orderBy: { cree_le: 'desc' },
      select: { id: true, mobile: true, taux_commission: true, expire_le: true, statut: true },
    });
    return rows.map((i) => ({
      ...i,
      mobile: masquerTelephone(i.mobile),
      statut: i.expire_le <= deps.horloge().toJSDate() ? 'expiree' : i.statut,
    }));
  });
  app.post('/partenariats/invitations-sms/:id/annuler', guard, async (req, reply) => {
    const params = z.object({ id: z.uuid() }).safeParse(req.params);
    if (!params.success) return reply.code(400).send({ etat: 'invalide' });
    const changed = await bdd.invitationInscription.updateMany({
      where: {
        id: params.data.id,
        apporteur_id: utilisateurDe(req).entreprise_id,
        statut: 'envoyee',
      },
      data: { statut: 'annulee', code_hash: null },
    });
    if (!changed.count) return reply.code(404).send({ etat: 'introuvable' });
    return { etat: 'annulee' };
  });
  const invalid = { etat: 'lien_invalide' };
  app.post('/inscription/consulter', async (req, reply) => {
    const input = tokenSchema.strict().safeParse(req.body);
    const row = input.success
      ? await bdd.invitationInscription.findFirst({
          where: active(input.data.jeton, deps.horloge().toJSDate()),
          include: { apporteur: { select: { raison_sociale: true } } },
        })
      : null;
    if (!row) return reply.code(410).send(invalid);
    const categories = await bdd.categorieIntervention.findMany({
      where: categoriesAvailable,
      select: { nom: true, code: true },
      orderBy: { nom: 'asc' },
    });
    return {
      entreprise: row.apporteur.raison_sociale,
      taux_commission: row.taux_commission,
      mobile: masquerTelephone(row.mobile),
      expire_le: row.expire_le,
      communes: towns,
      categories,
    };
  });
  app.post('/inscription/refuser', async (req, reply) => {
    const input = tokenSchema.strict().safeParse(req.body);
    if (!input.success) return reply.code(410).send(invalid);
    const result = await bdd.invitationInscription.updateMany({
      where: active(input.data.jeton, deps.horloge().toJSDate()),
      data: { statut: 'refusee', code_hash: null },
    });
    if (!result.count) return reply.code(410).send(invalid);
    return { etat: 'refusee' };
  });
  const limit = new Limiteur(5, 15 * 60 * 1000);
  app.post('/inscription/code', async (req, reply) => {
    const input = emailSchema.strict().safeParse(req.body);
    if (!input.success) return reply.code(400).send({ etat: 'email_invalide' });
    const now = deps.horloge();
    const { email, jeton } = input.data;
    const where = active(jeton, now.toJSDate());
    const row = await bdd.invitationInscription.findFirst({ where });
    if (!row) return reply.code(410).send(invalid);
    if (
      !limit.autorise(row.id, now.toMillis()) ||
      !limit.autorise(hacherJeton(email), now.toMillis())
    )
      return reply.code(429).send({ etat: 'trop_de_demandes' });
    const code = String(randomInt(100000, 1000000));
    const hash = codeHash(jeton, email, code);
    const changed = await bdd.invitationInscription.updateMany({
      where,
      data: { code_hash: hash, code_expire_le: now.plus({ minutes: 15 }).toJSDate(), essais: 0 },
    });
    if (!changed.count) return reply.code(410).send(invalid);
    const result = await envoyerNotification(deps, {
      entreprise_id: row.apporteur_id,
      canal: 'email',
      destinataire: email,
      modele: 'code_inscription',
      sujet: 'Vérifiez votre adresse e-mail',
      contenu: 'Code de vérification : ' + code + '. Valable 15 minutes. Ne le partagez pas.',
      cle_idempotence: 'code:' + randomUUID(),
      maintenant: now,
    });
    if (result !== 'envoyee') {
      await bdd.invitationInscription.updateMany({
        where: { id: row.id, code_hash: hash },
        data: { code_hash: null },
      });
      return reply.code(503).send({ etat: 'email_indisponible' });
    }
    return { etat: 'code_envoye' };
  });
  app.post('/inscription/accepter', async (req, reply) => {
    const input = profile.safeParse(req.body);
    if (!input.success) return reply.code(400).send({ etat: 'profil_invalide' });
    const result = await registerPartner(deps, input.data);
    if (result.error)
      return reply.code(result.error === 'lien_invalide' ? 410 : 409).send({ etat: result.error });
    return reply
      .header('cache-control', 'no-store')
      .header('set-cookie', cookieDeSession(result.sessionToken, req.protocol === 'https'))
      .send({ etat: 'inscrit' });
  });
}
