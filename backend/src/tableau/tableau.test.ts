import { randomInt } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { EntrepriseCreee } from '../bdd/seed.ts';
import { purgerDonnees } from '../taches/purges.ts';
import { creerBanc, idAppel, numeroFictif, DATE_DE_TEST, type Banc } from '../test-utils.ts';

let banc: Banc;
beforeAll(async () => {
  banc = await creerBanc();
});
afterAll(() => banc.fermer());

interface Compte {
  e: EntrepriseCreee;
  email: string;
  cookie: string;
}

const emailUnique = (): string => `compte-${String(randomInt(0, 1_000_000_000))}@test.invalid`;

/** Demande un lien depuis une adresse IP différente à chaque fois (limite : 5 par IP). */
function demanderLien(email: string): Promise<unknown> {
  return banc.app.inject({
    method: 'POST',
    url: '/auth/lien-magique',
    payload: { email },
    remoteAddress:
      '10.' +
      String(randomInt(0, 255)) +
      '.' +
      String(randomInt(0, 255)) +
      '.' +
      String(randomInt(1, 255)),
  });
}

function lienRecu(email: string): string {
  const message = banc.deps.email.envoyes.filter((m) => m.destinataire === email).at(-1);
  const jeton = /jeton=(\S+)/.exec(message?.texte ?? '')?.[1];
  if (jeton === undefined) throw new Error('aucun lien de connexion reçu');
  return jeton;
}

/** Crée une entreprise avec son compte, et ouvre une session (comme le ferait le navigateur). */
async function compte(options: Parameters<Banc['entreprise']>[0] = {}): Promise<Compte> {
  const email = emailUnique();
  const e = await banc.entreprise({ email, ...options });
  await demanderLien(email);
  const retour = await banc.app.inject({
    method: 'GET',
    url: `/auth/callback?jeton=${lienRecu(email)}`,
  });
  const cookie = String(retour.headers['set-cookie']).split(';')[0] ?? '';
  return { e, email, cookie };
}

const api = (
  c: Pick<Compte, 'cookie'> | null,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  payload?: object,
) =>
  banc.app.inject({
    method,
    url,
    headers: c === null ? {} : { cookie: c.cookie },
    ...(payload === undefined ? {} : { payload }),
  });

/** Un appel terminé avec prise de message, pour avoir des données à afficher. */
async function appelAvecMessage(e: EntrepriseCreee, appelant: string): Promise<string> {
  const appel = { call_id: idAppel(), numero: e.numero, appelant };
  await banc.outil('qualifier_demande', appel, { description: 'Fuite sous l’évier' });
  await banc.outil('prendre_message', appel, {
    client: { nom: 'M. Secret' },
    message: 'Rappeler pour une fuite',
  });
  await banc.finAppel({ call_id: appel.call_id, transcription: 'client : fuite sous l’évier' });
  return appel.call_id;
}

describe('connexion par lien magique (tâche 4.01)', () => {
  it('lien → session → /moi → déconnexion', async () => {
    const c = await compte({ raison_sociale: 'Plomberie Connectée' });
    const moi = await api(c, 'GET', '/moi');
    expect(moi.statusCode).toBe(200);
    expect(moi.json()).toMatchObject({
      email: c.email,
      role: 'proprietaire',
      entreprise: 'Plomberie Connectée',
    });
    expect(c.cookie).toMatch(/^session=/);

    expect((await api(c, 'POST', '/auth/deconnexion', {})).statusCode).toBe(200);
    expect((await api(c, 'GET', '/moi')).statusCode).toBe(401);
  });

  it('le cookie est httpOnly et la base ne contient que des empreintes des jetons', async () => {
    const email = emailUnique();
    await banc.entreprise({ email });
    await demanderLien(email);
    const jeton = lienRecu(email);
    const retour = await banc.app.inject({ method: 'GET', url: `/auth/callback?jeton=${jeton}` });
    expect(retour.statusCode).toBe(302);
    expect(String(retour.headers['set-cookie'])).toContain('HttpOnly');
    expect(String(retour.headers['set-cookie'])).toContain('SameSite=Lax');
    const liens = await banc.bdd.lienConnexion.findMany({ where: { utilisateur: { email } } });
    expect(liens).toHaveLength(1);
    expect(liens[0]?.jeton_hash).not.toBe(jeton);
    expect(liens[0]?.jeton_hash).toMatch(/^[0-9a-f]{64}$/);

    // Lien à usage unique.
    const rejoue = await banc.app.inject({ method: 'GET', url: `/auth/callback?jeton=${jeton}` });
    expect(rejoue.statusCode).toBe(410);
  });

  it('lien expiré après 15 minutes ; jeton inventé refusé', async () => {
    const email = emailUnique();
    await banc.entreprise({ email });
    await demanderLien(email);
    const jeton = lienRecu(email);
    banc.temps.avancer({ minutes: 16 });
    expect(
      (await banc.app.inject({ method: 'GET', url: `/auth/callback?jeton=${jeton}` })).statusCode,
    ).toBe(410);
    banc.temps.regler('2026-11-12T09:00');
    const invente = await banc.app.inject({
      method: 'GET',
      url: `/auth/callback?jeton=${'x'.repeat(43)}`,
    });
    expect(invente.statusCode).toBe(410);
  });

  it('ne révèle pas si un compte existe, et limite le nombre de demandes', async () => {
    const inconnu = emailUnique();
    const reponse = await banc.app.inject({
      method: 'POST',
      url: '/auth/lien-magique',
      payload: { email: inconnu },
    });
    expect(reponse.statusCode).toBe(200);
    expect(banc.deps.email.envoyes.filter((m) => m.destinataire === inconnu)).toHaveLength(0);
    expect(
      (
        await banc.app.inject({
          method: 'POST',
          url: '/auth/lien-magique',
          payload: { email: 'pas-un-email' },
        })
      ).statusCode,
    ).toBe(400);

    const email = emailUnique();
    const codes: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const r = await banc.app.inject({
        method: 'POST',
        url: '/auth/lien-magique',
        payload: { email },
        remoteAddress: '203.0.113.9',
      });
      codes.push(r.statusCode);
    }
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it('refuse l’accès sans session et les modifications venant d’un autre site', async () => {
    for (const url of [
      '/appels',
      '/demandes',
      '/rendez-vous',
      '/partenariats',
      '/missions',
      '/commissions',
      '/entreprise',
      '/tableau-de-bord',
    ]) {
      expect((await api(null, 'GET', url)).statusCode).toBe(401);
    }
    const c = await compte();
    const pirate = await banc.app.inject({
      method: 'PATCH',
      url: '/entreprise/assistant',
      headers: { cookie: c.cookie, origin: 'https://site-pirate.example' },
      payload: { assistant_actif: false },
    });
    expect(pirate.statusCode).toBe(403);
  });
});

describe('tableau de bord : appels et demandes (tâches 4.03 et 4.04)', () => {
  it('liste les appels de MON entreprise, avec filtres, détail et transcription', async () => {
    const c = await compte();
    const callId = await appelAvecMessage(c.e, '+33639300001');
    const liste = await api(c, 'GET', '/appels?issue=message');
    expect(liste.json()).toMatchObject({ total: 1, page: 1 });
    const premier = liste.json<{ appels: { id: string; resume: { categorie_code: string } }[] }>()
      .appels[0];
    expect(premier?.resume.categorie_code).toBe('fuite');
    expect((await api(c, 'GET', '/appels?issue=rdv')).json()).toMatchObject({ total: 0 });
    expect((await api(c, 'GET', '/appels?issue=nimporte')).statusCode).toBe(400);

    const detail = await api(c, 'GET', `/appels/${premier?.id ?? ''}`);
    expect(detail.json()).toMatchObject({
      fournisseur_call_id: callId,
      transcription: 'client : fuite sous l’évier',
    });
    expect(detail.json<{ outils: { nom: string }[] }>().outils.map((o) => o.nom)).toEqual([
      'qualifier_demande',
      'prendre_message',
    ]);

    const synthese = await api(c, 'GET', '/tableau-de-bord');
    expect(synthese.json()).toMatchObject({
      appels_7_jours: 1,
      demandes_a_rappeler: 1,
      rendez_vous_a_venir: 0,
    });
  });

  it('test 11 : une entreprise ne lit ni ne modifie jamais les données d’une autre', async () => {
    const a = await compte();
    const b = await compte();
    await appelAvecMessage(a.e, '+33639300002');
    const appelA = await banc.bdd.appel.findFirstOrThrow({
      where: { entreprise_id: a.e.entreprise_id },
    });
    const demandeA = await banc.bdd.demande.findFirstOrThrow({
      where: { entreprise_id: a.e.entreprise_id },
    });

    expect((await api(b, 'GET', '/appels')).json()).toMatchObject({ total: 0, appels: [] });
    expect((await api(b, 'GET', `/appels/${appelA.id}`)).statusCode).toBe(404);
    expect((await api(b, 'GET', '/demandes')).json()).toEqual([]);
    expect((await api(b, 'PATCH', `/demandes/${demandeA.id}`, { traitee: true })).statusCode).toBe(
      404,
    );
    expect((await api(b, 'PUT', `/artisans/${a.e.artisan_id}/horaires`, [])).statusCode).toBe(404);
    const dump = JSON.stringify([
      (await api(b, 'GET', '/rendez-vous')).json(),
      (await api(b, 'GET', '/missions')).json(),
    ]);
    expect(dump).not.toContain('M. Secret');
    expect((await banc.bdd.demande.findUniqueOrThrow({ where: { id: demandeA.id } })).statut).toBe(
      'a_rappeler',
    );
  });

  it('demande à rappeler → « traitée »', async () => {
    const c = await compte();
    await appelAvecMessage(c.e, '+33639300003');
    const aRappeler = (await api(c, 'GET', '/demandes?statut=a_rappeler')).json<
      { id: string; client: { nom: string } }[]
    >();
    expect(aRappeler).toHaveLength(1);
    expect(aRappeler[0]?.client.nom).toBe('M. Secret');
    const traitee = await api(c, 'PATCH', `/demandes/${aRappeler[0]?.id ?? ''}`, {
      traitee: true,
      notes: 'Rappelé, RDV pris par téléphone',
    });
    expect(traitee.json()).toMatchObject({
      statut: 'cloturee',
      notes: 'Rappelé, RDV pris par téléphone',
    });
    expect((await api(c, 'GET', '/demandes?statut=a_rappeler')).json()).toEqual([]);
  });
});

describe('paramètres (tâche 4.08) et agenda', () => {
  it('une modification de l’accueil est prise en compte au prochain appel', async () => {
    const c = await compte({ raison_sociale: 'Plomberie Réglages' });
    const modif = await api(c, 'PATCH', '/entreprise/assistant', {
      message_accueil: 'Bienvenue chez Plomberie Réglages !',
      transfert_actif: true,
      numero_transfert: '06 39 30 00 99',
    });
    expect(modif.json()).toMatchObject({ transfert_actif: true, numero_transfert: '+33639300099' });

    const accueil = await banc.outil('debut_appel', { call_id: idAppel(), numero: c.e.numero });
    expect(accueil.message_agent).toContain('Bienvenue chez Plomberie Réglages !');
    // L'annonce obligatoire reste présente, même avec un message personnalisé.
    expect(accueil.message_agent).toContain('assistant virtuel');
    expect(accueil.donnees['transfert_possible']).toBe(true);

    expect(
      (await api(c, 'PATCH', '/entreprise/assistant', { numero_transfert: '12' })).statusCode,
    ).toBe(400);
    expect((await api(c, 'PATCH', '/entreprise/assistant', { champ_inconnu: 1 })).statusCode).toBe(
      400,
    );
    const audit = await banc.bdd.journalAudit.count({
      where: { entreprise_id: c.e.entreprise_id, action: 'parametres_assistant' },
    });
    expect(audit).toBe(1);
  });

  it('horaires et congés modifiés depuis le tableau de bord changent les créneaux proposés', async () => {
    const c = await compte();
    const horaires = await api(c, 'PUT', `/artisans/${c.e.artisan_id}/horaires`, [
      { jour: 5, debut: '14:00', fin: '18:00' },
    ]);
    expect(horaires.statusCode).toBe(200);
    expect(
      (
        await api(c, 'PUT', `/artisans/${c.e.artisan_id}/horaires`, [
          { jour: 5, debut: '18:00', fin: '14:00' },
        ])
      ).statusCode,
    ).toBe(400);

    const creneaux = async (): Promise<string[]> => {
      const appel = { call_id: idAppel(), numero: c.e.numero, appelant: '+33639300004' };
      await banc.outil('qualifier_demande', appel, { description: 'Fuite sous l’évier' });
      await banc.outil('verifier_zone', appel, {
        adresse_texte: '12 rue de la Paix, 73000 Chambéry',
      });
      const dispo = await banc.outil('verifier_disponibilite', appel);
      return ((dispo.donnees['creneaux'] ?? []) as { libelle_oral: string }[]).map(
        (x) => x.libelle_oral,
      );
    };
    expect((await creneaux())[0]).toBe('vendredi 13 novembre entre 14 h et 15 h 30');

    const conge = await api(c, 'POST', `/artisans/${c.e.artisan_id}/indisponibilites`, {
      debut: '2026-11-13T00:00:00+01:00',
      fin: '2026-11-14T00:00:00+01:00',
      motif: 'Congé',
    });
    expect(conge.statusCode).toBe(200);
    expect((await creneaux())[0]).toBe('vendredi 20 novembre entre 14 h et 15 h 30');
    const supprime = await api(c, 'DELETE', `/indisponibilites/${conge.json<{ id: string }>().id}`);
    expect(supprime.statusCode).toBe(200);
    expect((await creneaux())[0]).toBe('vendredi 13 novembre entre 14 h et 15 h 30');
  });
});

describe('partenaires, missions et commissions depuis le tableau de bord (tâches 4.06 et 4.07)', () => {
  it('invitation → acceptation → mission → intervention → commission payée', async () => {
    const a = await compte({ raison_sociale: 'Apporteur SARL' });
    const p = await compte({ raison_sociale: 'Partenaire SARL', accepte_missions: true });

    const invitation = await api(a, 'POST', '/partenariats/invitations', {
      contact: p.email,
      taux_commission: 12,
    });
    expect(invitation.statusCode).toBe(200);
    const id = invitation.json<{ id: string }>().id;
    expect((await api(a, 'POST', `/partenariats/${id}/accepter`)).statusCode).toBe(404);
    expect((await api(p, 'POST', `/partenariats/${id}/accepter`)).json()).toMatchObject({
      statut: 'actif',
    });
    expect((await api(a, 'GET', '/partenariats')).json()).toMatchObject([
      {
        mon_role: 'apporteur',
        autre_entreprise: 'Partenaire SARL',
        taux_commission: '12',
        statut: 'actif',
      },
    ]);
    expect((await api(p, 'GET', '/partenariats')).json()).toMatchObject([
      { mon_role: 'partenaire', autre_entreprise: 'Apporteur SARL' },
    ]);

    // L'apporteur est complet : la mission part chez le partenaire.
    await banc.bdd.indisponibilite.create({
      data: {
        artisan_id: a.e.artisan_id,
        debut: new Date('2026-11-01T00:00:00Z'),
        fin: new Date('2026-12-31T00:00:00Z'),
      },
    });
    const appel = { call_id: idAppel(), numero: a.e.numero, appelant: '+33639300005' };
    await banc.outil('qualifier_demande', appel, { description: 'Fuite sous l’évier' });
    await banc.outil('verifier_zone', appel, {
      adresse_texte: '12 rue de la Paix, 73000 Chambéry',
    });
    const lancee = await banc.outil('chercher_partenaire', appel, {
      consentement_transmission: true,
      client: { nom: 'Mme Cliente' },
    });
    expect(lancee.etat).toBe('recherche_lancee');

    // Côté partenaire, avant acceptation : ni nom, ni téléphone, ni adresse.
    const avant = await api(p, 'GET', '/missions?sens=recues');
    expect(avant.json()).toMatchObject([
      { reponse: 'en_attente', apporteur: 'Apporteur SARL', client: null, adresse: null },
    ]);
    expect(avant.body).not.toContain('Mme Cliente');
    expect(avant.body).not.toContain('rue de la Paix');

    const sms =
      banc.deps.sms.envoyes.filter((m) => m.destinataire === p.e.mobile).at(-1)?.texte ?? '';
    await banc.app.inject({
      method: 'POST',
      url: `/m/${/\/m\/(\S+)$/.exec(sms)?.[1] ?? ''}/accepter`,
    });

    const apres = (await api(p, 'GET', '/missions?sens=recues')).json<
      { rendez_vous_id: string; client: { nom: string } }[]
    >();
    expect(apres[0]?.client.nom).toBe('Mme Cliente');
    expect((await api(a, 'GET', '/missions?sens=donnees')).json()).toMatchObject([
      { statut: 'acceptee', partenaire: 'Partenaire SARL', commission: { statut: 'prevue' } },
    ]);

    const rdvId = apres[0]?.rendez_vous_id ?? '';
    expect(
      (await api(a, 'POST', `/rendez-vous/${rdvId}/intervention`, { statut: 'realisee' }))
        .statusCode,
    ).toBe(404);
    const declaration = await api(p, 'POST', `/rendez-vous/${rdvId}/intervention`, {
      statut: 'realisee',
      montant_ht: '200',
      paye: true,
    });
    expect(declaration.statusCode).toBe(200);

    const dues = (await api(a, 'GET', '/commissions?statut=due')).json<
      { id: string; sens: string; montant_eur: string }[]
    >();
    expect(dues).toMatchObject([
      { sens: 'a_recevoir', montant_eur: '24', autre_entreprise: 'Partenaire SARL' },
    ]);
    expect((await api(p, 'GET', '/commissions')).json()).toMatchObject([
      { sens: 'a_verser', statut: 'due' },
    ]);
    expect(
      (await api(p, 'PATCH', `/commissions/${dues[0]?.id ?? ''}`, { statut: 'payee' })).statusCode,
    ).toBe(404);
    expect(
      (await api(a, 'PATCH', `/commissions/${dues[0]?.id ?? ''}`, { statut: 'payee' })).json(),
    ).toMatchObject({ statut: 'payee' });
  });
});

describe('inscription par SMS fictif [4.02]', () => {
  const send = (a: Compte, contact: string) =>
    api(a, 'POST', '/partenariats/invitations', { contact, taux_commission: 12 });
  const sms = (mobile: string) => banc.deps.sms.envoyes.filter((s) => s.destinataire === mobile);
  const post = (path: string, data: object) => api(null, 'POST', '/inscription/' + path, data);
  async function invite(a: Compte, mobile = numeroFictif(true)) {
    const result = await send(a, mobile);
    expect(result.statusCode).toBe(200);
    const jeton = /#invitation=(\S+)$/.exec(sms(mobile).at(-1)?.texte ?? '')?.[1] ?? '';
    expect(jeton).toHaveLength(43);
    expect(result.body).not.toContain(jeton);
    return { mobile, jeton, id: result.json<{ id: string }>().id };
  }
  async function form(jeton: string, email = emailUnique()) {
    expect((await post('code', { jeton, email })).statusCode).toBe(200);
    const message = banc.deps.email.envoyes.filter((m) => m.destinataire === email).at(-1);
    const code = /\b\d{6}\b/.exec(message?.texte ?? '')?.[0] ?? '';
    expect(code).toHaveLength(6);
    return {
      jeton,
      email,
      code,
      raison_sociale: 'Atelier partenaire',
      nom: 'Martin',
      prenom: 'Camille',
      communes: ['73065'],
      jours: [4],
      debut: '13:00',
      fin: '18:00',
      categories: ['fuite'],
      urgences: false,
      accepte: true,
    };
  }

  it('du SMS à la commission des deux entreprises, une seule inscription même sur double clic', async () => {
    const a = await compte({ raison_sociale: 'Atelier Julien' });
    const { jeton, mobile } = await invite(a);
    expect(sms(mobile)).toHaveLength(1);
    expect((await post('consulter', { jeton })).json()).toMatchObject({
      entreprise: 'Atelier Julien',
      taux_commission: '12',
    });
    expect((await api(a, 'GET', '/partenariats')).json()).toEqual([]);
    const profile = await form(jeton);
    const responses = await Promise.all([post('accepter', profile), post('accepter', profile)]);
    expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 410]);
    const p = {
      cookie:
        String(responses.find((r) => r.statusCode === 200)?.headers['set-cookie']).split(';')[0] ??
        '',
    };
    expect((await api(p, 'GET', '/moi')).json()).toMatchObject({
      entreprise: 'Atelier partenaire',
      email: profile.email,
      role: 'proprietaire',
    });
    expect((await api(a, 'GET', '/partenariats')).json()).toMatchObject([
      { statut: 'actif', taux_commission: '12', autre_entreprise: 'Atelier partenaire' },
    ]);
    expect(await banc.bdd.entreprise.count({ where: { telephone_contact: mobile } })).toBe(1);
    expect((await post('consulter', { jeton })).statusCode).toBe(410);
    await banc.bdd.indisponibilite.create({
      data: {
        artisan_id: a.e.artisan_id,
        debut: new Date('2026-11-01T00:00:00Z'),
        fin: new Date('2026-12-31T00:00:00Z'),
      },
    });
    const client = numeroFictif(true);
    const appel = { call_id: idAppel(), numero: a.e.numero, appelant: client };
    await banc.outil('qualifier_demande', appel, { description: 'Fuite sous l’évier' });
    await banc.outil('verifier_zone', appel, {
      adresse_texte: '12 rue de la Paix, 73000 Chambéry',
    });
    expect((await banc.outil('verifier_disponibilite', appel)).etat).toBe('aucun_creneau');
    expect(
      (
        await banc.outil('chercher_partenaire', appel, {
          consentement_transmission: true,
          client: { nom: 'Mme Cliente' },
        })
      ).etat,
    ).toBe('recherche_lancee');
    const before = await api(p, 'GET', '/missions?sens=recues');
    expect(before.json()).toMatchObject([{ reponse: 'en_attente', client: null, adresse: null }]);
    expect(before.body).not.toContain(client);
    expect(sms(client)).toHaveLength(0);
    expect(sms(mobile)).toHaveLength(2);
    const proposal = sms(mobile)[1]?.texte ?? '';
    expect(proposal).toContain('13 h');
    expect(proposal).toContain('12 %');
    const link = /\/m\/(\S+)$/.exec(proposal)?.[1] ?? '';
    const acceptance = await banc.app.inject({
      method: 'POST',
      url: '/m/' + link + '/accepter',
      headers: { accept: 'application/json' },
    });
    expect(acceptance.json()).toMatchObject({ etat: 'acceptee' });
    expect(sms(client)).toHaveLength(1);
    const accepted = (await api(p, 'GET', '/missions?sens=recues')).json<
      { rendez_vous_id: string }[]
    >();
    expect(accepted).toMatchObject([{ client: { nom: 'Mme Cliente' } }]);
    const id = accepted[0]?.rendez_vous_id ?? '';
    expect((await api(p, 'GET', '/rendez-vous')).body).toContain(id);
    const path = '/rendez-vous/' + id + '/intervention';
    const work = { statut: 'realisee', montant_ht: '200' };
    banc.temps.avancer({ hours: 6 });
    try {
      expect((await api(p, 'POST', path, { ...work, paye: false })).statusCode).toBe(200);
      expect((await api(a, 'GET', '/commissions?statut=due')).json()).toEqual([]);
      expect((await api(p, 'POST', path, { ...work, paye: true })).statusCode).toBe(200);
      for (const [actor, sens] of [
        [a, 'a_recevoir'],
        [p, 'a_verser'],
      ] as const) {
        expect((await api(actor, 'GET', '/commissions')).json()).toMatchObject([
          { sens, statut: 'due', montant_eur: '24' },
        ]);
      }
    } finally {
      banc.temps.regler(DATE_DE_TEST);
    }
  });
  it('isole les invitations et invalide les liens refusés, annulés ou périmés', async () => {
    const a = await compte(),
      b = await compte();
    const { jeton, id, mobile } = await invite(a);
    expect((await send(a, mobile.replace('+33', '0'))).statusCode).toBe(409);
    expect(sms(mobile)).toHaveLength(1);
    const path = '/partenariats/invitations-sms';
    expect((await api(b, 'GET', path)).json()).toEqual([]);
    const own = await api(a, 'GET', path);
    expect(own.body).not.toContain(jeton);
    expect(own.body).not.toContain(mobile);
    expect((await api(b, 'POST', path + '/' + id + '/annuler')).statusCode).toBe(404);
    expect((await api(a, 'POST', path + '/' + id + '/annuler')).statusCode).toBe(200);
    expect((await post('consulter', { jeton })).statusCode).toBe(410);
    const second = await invite(a, mobile);
    expect((await post('refuser', { jeton: second.jeton })).statusCode).toBe(200);
    expect((await post('code', { jeton: second.jeton, email: emailUnique() })).statusCode).toBe(
      410,
    );
    const third = await invite(a, mobile);
    banc.temps.avancer({ hours: 72 });
    try {
      expect((await post('consulter', { jeton: third.jeton })).statusCode).toBe(410);
      expect((await api(a, 'GET', path)).json()).toMatchObject([{ statut: 'expiree' }]);
      expect(await banc.bdd.entreprise.count({ where: { telephone_contact: mobile } })).toBe(0);
    } finally {
      banc.temps.regler(DATE_DE_TEST);
    }
  });
  it('interdit un taux modifié, un accord absent, un e-mail usurpé et un profil invalide', async () => {
    const a = await compte();
    const { jeton, mobile } = await invite(a);
    const data = await form(jeton);
    for (const override of [
      { taux_commission: 0 },
      { mobile: a.e.mobile },
      { accepte: false },
      { debut: '18:00' },
      { jours: [] },
      { communes: ['99999'] },
      { categories: ['absent'] },
      { email: emailUnique() },
    ]) {
      expect((await post('accepter', { ...data, ...override })).statusCode).toBeGreaterThanOrEqual(
        400,
      );
    }
    const duplicate = await form(jeton, a.email);
    expect((await post('accepter', duplicate)).json()).toEqual({ etat: 'compte_existant' });
    expect(await banc.bdd.entreprise.count({ where: { telephone_contact: mobile } })).toBe(0);
    expect((await api(a, 'GET', '/partenariats')).json()).toEqual([]);
  });
  it('refuse les codes expirés et limite les essais, puis accepte un nouveau code', async () => {
    const a = await compte();
    const { jeton } = await invite(a);
    const data = await form(jeton);
    banc.temps.avancer({ minutes: 15 });
    try {
      expect((await post('accepter', data)).json()).toEqual({ etat: 'code_expire' });
      const fresh = await form(jeton);
      for (let i = 0; i < 5; i++)
        expect((await post('accepter', { ...fresh, code: '000000' })).json()).toEqual({
          etat: 'code_incorrect',
        });
      expect((await post('accepter', fresh)).json()).toEqual({ etat: 'code_expire' });
      expect((await post('accepter', await form(jeton))).statusCode).toBe(200);
    } finally {
      banc.temps.regler(DATE_DE_TEST);
    }
  });
  it('reprend après panne SMS puis e-mail, sans créer deux invitations simultanées', async () => {
    const a = await compte();
    const mobile = numeroFictif(true);
    banc.deps.sms.enPanne = true;
    try {
      expect((await send(a, mobile)).statusCode).toBe(503);
    } finally {
      banc.deps.sms.enPanne = false;
    }
    expect(sms(mobile)).toHaveLength(0);
    const results = await Promise.all([send(a, mobile), send(a, mobile)]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(sms(mobile)).toHaveLength(1);
    const jeton = /#invitation=(\S+)$/.exec(sms(mobile)[0]?.texte ?? '')?.[1] ?? '';
    banc.deps.email.enPanne = true;
    try {
      expect((await post('code', { jeton, email: emailUnique() })).statusCode).toBe(503);
    } finally {
      banc.deps.email.enPanne = false;
    }
    expect((await post('accepter', await form(jeton))).statusCode).toBe(200);
  });
});

describe('administration et page du tableau de bord (tâches 4.09 et 4.10)', () => {
  it('réserve les routes d’administration au rôle admin_plateforme', async () => {
    const simple = await compte();
    expect((await api(simple, 'GET', '/admin/entreprises')).statusCode).toBe(403);
    const admin = await compte({ admin: true, raison_sociale: 'Plateforme Admin' });
    const entreprises = await api(admin, 'GET', '/admin/entreprises');
    expect(entreprises.statusCode).toBe(200);
    expect(entreprises.body).toContain('Plateforme Admin');
    expect((await api(admin, 'GET', '/admin/appels')).statusCode).toBe(200);
  });

  it('sert la page /app avec une politique de sécurité stricte', async () => {
    const page = await banc.app.inject({ method: 'GET', url: '/app' });
    expect(page.statusCode).toBe(200);
    expect(page.headers['content-security-policy']).toContain("script-src 'self'");
    expect(page.body).toContain('width=device-width');
    expect(page.body).not.toContain('onclick=');
    const script = await banc.app.inject({ method: 'GET', url: '/app/app.js' });
    expect(script.headers['content-type']).toContain('text/javascript');
    expect(script.body).not.toContain('innerHTML');
    expect((await banc.app.inject({ method: 'GET', url: '/app/style.css' })).statusCode).toBe(200);
  });
});

describe('purges RGPD (tâche 5.05)', () => {
  it('efface une transcription de 91 jours, garde celle de 89 jours et le résumé structuré', async () => {
    const e = await banc.entreprise();
    const creer = async (jours: number): Promise<string> => {
      banc.temps.regler('2026-11-12T09:00');
      banc.temps.avancer({ days: -jours });
      const callId = await appelAvecMessage(e, `+336393${String(randomInt(10000, 99999))}`);
      // Les dates automatiques (cree_le) sont celles du système : on les recale pour le test.
      const debut = banc.temps.horloge().toJSDate();
      const appel = await banc.bdd.appel.update({
        where: { fournisseur_call_id: callId },
        data: { debut },
      });
      await banc.bdd.notification.updateMany({
        where: { appel_id: appel.id },
        data: { cree_le: debut },
      });
      return appel.id;
    };
    const ancien = await creer(91);
    const sansTranscription = await creer(92);
    await banc.bdd.appel.update({
      where: { id: sansTranscription },
      data: { transcription: null },
    });
    const recent = await creer(89);
    banc.temps.regler('2026-11-12T09:00');

    const bilan = await purgerDonnees(banc.deps);
    expect(bilan.transcriptions).toBeGreaterThanOrEqual(1);

    const a = await banc.bdd.appel.findUniqueOrThrow({
      where: { id: ancien },
      include: { outils: true, demande: true },
    });
    expect(a.transcription).toBeNull();
    expect(a.demande?.description).toBeNull();
    const autre = await banc.bdd.appel.findUniqueOrThrow({
      where: { id: sansTranscription },
      include: { demande: true, outils: true },
    });
    expect(autre.demande?.description).toBeNull();
    expect(autre.outils.length).toBeGreaterThan(0);
    expect(
      autre.outils.every(
        (o) => JSON.stringify(o.entree) === '{}' && JSON.stringify(o.sortie) === '{}',
      ),
    ).toBe(true);
    expect(autre.resume).toMatchObject({ issue: 'message', description: null });
    expect(a.outils.every((o) => JSON.stringify(o.entree) === '{}')).toBe(true);
    expect(a.resume).toMatchObject({
      issue: 'message',
      categorie_code: 'fuite',
      description: null,
    });
    const notifs = await banc.bdd.notification.findMany({ where: { appel_id: ancien } });
    expect(notifs.every((n) => n.contenu === '(contenu purgé)')).toBe(true);

    const r = await banc.bdd.appel.findUniqueOrThrow({
      where: { id: recent },
      include: { demande: true },
    });
    expect(r.transcription).toBe('client : fuite sous l’évier');
    expect(r.demande?.description).not.toBeNull();
  });

  it('supprime les faux appels et le démarchage après 30 jours, et les sessions expirées', async () => {
    const e = await banc.entreprise();
    banc.temps.regler('2026-10-10T09:00');
    const faux = idAppel();
    await banc.finAppel({ call_id: faux, numero_appele: e.numero, raison_fin: 'silence' });
    const demarchage = { call_id: idAppel(), numero: e.numero };
    await banc.outil('qualifier_demande', demarchage, {
      description: 'Nous proposons des panneaux solaires',
    });
    await banc.bdd.demande.updateMany({
      where: { entreprise_id: e.entreprise_id },
      data: { cree_le: new Date('2026-10-10T07:00:00Z') },
    });
    const c = await compte();
    banc.temps.regler('2026-12-15T09:00');

    const bilan = await purgerDonnees(banc.deps);
    expect(bilan.faux_appels).toBeGreaterThanOrEqual(1);
    expect(bilan.demarchages).toBeGreaterThanOrEqual(1);
    expect(await banc.bdd.appel.count({ where: { fournisseur_call_id: faux } })).toBe(0);
    expect(await banc.bdd.demande.count({ where: { entreprise_id: e.entreprise_id } })).toBe(0);
    // Session de plus de 30 jours : supprimée, donc plus d'accès.
    expect((await api(c, 'GET', '/moi')).statusCode).toBe(401);
    expect(
      await banc.bdd.journalAudit.count({ where: { action: 'purge_rgpd' } }),
    ).toBeGreaterThanOrEqual(1);
    banc.temps.regler('2026-11-12T09:00');
  });
});
