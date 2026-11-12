import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { creerBanc, idAppel, numeroFictif, type Banc } from '../test-utils.ts';
import { messageAccueil } from './outils/appel.ts';

let banc: Banc;
beforeAll(async () => {
  banc = await creerBanc();
});
afterAll(() => banc.fermer());

describe('authentification des outils (tâche 1.06)', () => {
  it('refuse un secret absent ou invalide (401)', async () => {
    const e = await banc.entreprise();
    const charge = {
      call_id: idAppel(),
      tool_call_id: 't1',
      numero_appele: e.numero,
      arguments: {},
    };
    const sans = await banc.app.inject({
      method: 'POST',
      url: '/agent/tools/debut_appel',
      payload: charge,
    });
    expect(sans.statusCode).toBe(401);
    const faux = await banc.app.inject({
      method: 'POST',
      url: '/agent/tools/debut_appel',
      headers: { 'x-agent-secret': 'mauvais-secret' },
      payload: charge,
    });
    expect(faux.statusCode).toBe(401);
    expect(await banc.bdd.appel.count({ where: { fournisseur_call_id: charge.call_id } })).toBe(0);
  });

  it('répond toujours 200 avec un état explicite : outil inconnu, numéro inconnu, requête invalide', async () => {
    const e = await banc.entreprise();
    expect(
      (await banc.outil('outil_qui_n_existe_pas', { call_id: idAppel(), numero: e.numero })).etat,
    ).toBe('outil_inconnu');
    expect(
      (await banc.outil('debut_appel', { call_id: idAppel(), numero: numeroFictif() })).etat,
    ).toBe('numero_inconnu');
    const invalide = await banc.app.inject({
      method: 'POST',
      url: '/agent/tools/debut_appel',
      headers: { 'x-agent-secret': banc.deps.config.AGENT_TOOLS_SECRET },
      payload: { arguments: {} },
    });
    expect(invalide.statusCode).toBe(200);
    expect(invalide.json<{ etat: string }>().etat).toBe('requete_invalide');
  });
});

describe('debut_appel (tâche 1.06)', () => {
  it('donne le nom de l’entreprise et un accueil avec l’annonce « assistant virtuel »', async () => {
    const e = await banc.entreprise({ raison_sociale: 'Plomberie Durand', prenom: 'Paul' });
    const r = await banc.outil('debut_appel', { call_id: idAppel(), numero: e.numero });
    expect(r.etat).toBe('ok');
    expect(r.donnees['entreprise']).toEqual({ nom: 'Plomberie Durand', prenom_artisan: 'Paul' });
    expect(r.message_agent).toContain('Plomberie Durand');
    expect(r.message_agent).toContain('assistant virtuel');
    expect(r.message_agent).toContain('transcrit');
    expect((r.donnees['categories'] as { code: string }[]).map((c) => c.code)).toContain('fuite');
    expect(r.donnees['client_connu']).toBeNull();
  });

  it('déduit l’entreprise du numéro appelé, pas des arguments (multi-entreprise)', async () => {
    const a = await banc.entreprise({ raison_sociale: 'Entreprise A' });
    const b = await banc.entreprise({ raison_sociale: 'Entreprise B' });
    const r = await banc.outil(
      'debut_appel',
      { call_id: idAppel(), numero: b.numero },
      { entreprise_id: a.entreprise_id, numero_appele: a.numero },
    );
    expect(r.donnees['entreprise']).toMatchObject({ nom: 'Entreprise B' });
  });

  it('garde l’entreprise de l’appel même si un autre numéro est envoyé ensuite', async () => {
    const a = await banc.entreprise({ raison_sociale: 'Entreprise A' });
    const b = await banc.entreprise({ raison_sociale: 'Entreprise B' });
    const call_id = idAppel();
    await banc.outil('debut_appel', { call_id, numero: a.numero });
    await banc.outil(
      'qualifier_demande',
      { call_id, numero: b.numero },
      { description: 'Fuite sous évier' },
    );
    expect(await banc.bdd.demande.count({ where: { entreprise_id: a.entreprise_id } })).toBe(1);
    expect(await banc.bdd.demande.count({ where: { entreprise_id: b.entreprise_id } })).toBe(0);
  });

  it('reconnaît un client déjà connu', async () => {
    const e = await banc.entreprise();
    await banc.bdd.client.create({
      data: { entreprise_id: e.entreprise_id, telephone: '+33639000111', nom: 'Mme Durand' },
    });
    const r = await banc.outil('debut_appel', {
      call_id: idAppel(),
      numero: e.numero,
      appelant: '06 39 00 01 11',
    });
    expect(r.donnees['client_connu']).toEqual({ nom: 'Mme Durand', prochain_rdv: null });
  });

  it('est idempotent : un tool_call_id rejoué renvoie la même réponse sans rien recréer', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero };
    const r1 = await banc.outil('debut_appel', appel, {}, 'meme-id');
    const r2 = await banc.outil('debut_appel', appel, {}, 'meme-id');
    expect(r2).toEqual(r1);
    const journal = await banc.bdd.appelOutil.findMany({
      where: { tool_call_id: 'meme-id', appel: { entreprise_id: e.entreprise_id } },
    });
    expect(journal).toHaveLength(1);
    expect(journal[0]?.latence_ms).toBeGreaterThanOrEqual(0);
  });

  it('signale un assistant désactivé et une boucle de transfert', async () => {
    const e = await banc.entreprise();
    const boucle = await banc.outil('debut_appel', {
      call_id: idAppel(),
      numero: e.numero,
      appelant: e.numero,
    });
    expect(boucle.etat).toBe('boucle_transfert');

    await banc.bdd.parametresAssistant.update({
      where: { entreprise_id: e.entreprise_id },
      data: { assistant_actif: false },
    });
    const r = await banc.outil('debut_appel', { call_id: idAppel(), numero: e.numero });
    expect(r.etat).toBe('assistant_desactive');
  });

  it('un accueil personnalisé ne peut pas supprimer l’annonce obligatoire', () => {
    expect(messageAccueil('X', 'Paul', 'Bienvenue chez X !')).toContain('assistant virtuel');
    const complet = 'Bonjour, ici l’assistant virtuel de Paul, cet appel est transcrit.';
    expect(messageAccueil('X', 'Paul', complet)).toBe(complet);
  });
});

describe('qualifier_demande et prendre_message (tâches 1.07 et 1.11)', () => {
  it('scénario N3 : demande de devis → prise de message, demande en base', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: '+33639000222' };
    await banc.outil('debut_appel', appel);
    const q = await banc.outil('qualifier_demande', appel, {
      description: 'Je voudrais un devis pour refaire ma salle de bain à Annecy',
    });
    expect(q.etat).toBe('ok');
    expect(q.donnees).toMatchObject({
      categorie_code: 'devis',
      urgence: false,
      prise_de_message_conseillee: true,
    });
    expect((q.donnees['questions_manquantes'] as string[]).length).toBeGreaterThan(0);

    const m = await banc.outil('prendre_message', appel, {
      client: { nom: 'M. Petit' },
      commune: 'Annecy',
      message: 'Devis salle de bain complète, disponible en soirée',
      rappel_souhaite: 'après 18 h',
    });
    expect(m.etat).toBe('ok');
    expect(m.donnees['delai_rappel_oral']).toBe('dans la journée');

    const demande = await banc.bdd.demande.findFirstOrThrow({
      where: { entreprise_id: e.entreprise_id },
      include: { client: true, categorie: true },
    });
    expect(demande.statut).toBe('a_rappeler');
    expect(demande.categorie?.code).toBe('devis');
    expect(demande.client).toMatchObject({ nom: 'M. Petit', telephone: '+33639000222' });
    expect(demande.commune).toBe('Annecy');
    expect(demande.rappel_souhaite).toBe('après 18 h');
    expect(banc.deps.sms.envoyes.filter((s) => s.destinataire === e.mobile)).toHaveLength(0);
  });

  it('scénario P4 : commande de pizza → hors sujet, rien en base', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero };
    const q = await banc.outil('qualifier_demande', appel, {
      description: 'Je voudrais commander une pizza',
    });
    expect(q.etat).toBe('hors_sujet');
    expect(q.message_agent).toContain('plomberie');
    expect(await banc.bdd.demande.count({ where: { entreprise_id: e.entreprise_id } })).toBe(0);
  });

  it('scénario N8 : numéro masqué → le numéro est demandé, puis normalisé en E.164', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: null };
    const sans = await banc.outil('prendre_message', appel, {
      message: 'Rappelez-moi pour une fuite',
    });
    expect(sans.etat).toBe('telephone_manquant');
    const invalide = await banc.outil('prendre_message', appel, {
      client: { telephone: '06 12' },
      message: 'Rappelez-moi pour une fuite',
    });
    expect(invalide.etat).toBe('telephone_invalide');
    const ok = await banc.outil('prendre_message', appel, {
      client: { telephone: '06 39 00 03 33' },
      message: 'Rappelez-moi pour une fuite',
    });
    expect(ok.etat).toBe('ok');
    const client = await banc.bdd.client.findFirstOrThrow({
      where: { entreprise_id: e.entreprise_id },
    });
    expect(client.telephone).toBe('+33639000333');
  });

  it('scénario U2 : odeur de gaz → consignes, alerte immédiate de l’artisan, pas de RDV', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: '+33639000444' };
    const q = await banc.outil('qualifier_demande', appel, {
      description: 'Ça sent le gaz dans ma cuisine',
    });
    expect(q.etat).toBe('danger_gaz');
    expect(q.message_agent).toContain('0 800 47 33 33');
    expect(q.donnees['rendez_vous_autorise']).toBe(false);
    const alertes = banc.deps.sms.envoyes.filter((s) => s.destinataire === e.mobile);
    expect(alertes).toHaveLength(1);
    expect(alertes[0]?.texte).toContain('ALERTE GAZ');
    const demande = await banc.bdd.demande.findFirstOrThrow({
      where: { entreprise_id: e.entreprise_id },
    });
    expect(demande).toMatchObject({
      niveau_urgence: 'danger',
      statut: 'a_rappeler',
      urgence: true,
    });
  });

  it('scénario U1 : dégât des eaux → consigne « couper l’eau », transfert, sinon alerte SMS', async () => {
    const e = await banc.entreprise({ transfert_actif: true });
    const appel = { call_id: idAppel(), numero: e.numero, appelant: '+33639000555' };
    const q = await banc.outil('qualifier_demande', appel, {
      description: 'Ça coule du plafond chez le voisin du dessous !',
    });
    expect(q.donnees).toMatchObject({
      categorie_code: 'fuite',
      urgence: true,
      niveau_urgence: 'elevee',
    });
    expect(q.message_agent).toContain('coupez l’arrivée d’eau');

    const t = await banc.outil('transferer_artisan', appel, { motif: 'urgence' });
    expect(t.etat).toBe('ok');
    expect(t.donnees['numero_transfert']).toBe(e.mobile);

    // Le transfert n'aboutit pas : prise de message urgente + alerte SMS.
    const m = await banc.outil('prendre_message', appel, { message: 'Fuite au plafond, urgent' });
    expect(m.donnees['delai_rappel_oral']).toBe('dès que possible');
    const alertes = banc.deps.sms.envoyes.filter((s) => s.destinataire === e.mobile);
    expect(alertes).toHaveLength(1);
    expect(alertes[0]?.texte).toContain('URGENCE');
  });

  it('transfert : désactivé, ou refusé en dehors des horaires', async () => {
    const sans = await banc.entreprise();
    expect(
      (await banc.outil('transferer_artisan', { call_id: idAppel(), numero: sans.numero })).etat,
    ).toBe('transfert_desactive');
    const avec = await banc.entreprise({ transfert_actif: true });
    banc.temps.regler('2026-11-12T23:00');
    expect(
      (await banc.outil('transferer_artisan', { call_id: idAppel(), numero: avec.numero })).etat,
    ).toBe('hors_horaires_transfert');
    banc.temps.regler('2026-11-12T09:00');
  });

  it('refuse des arguments invalides sans planter', async () => {
    const e = await banc.entreprise();
    const r = await banc.outil(
      'qualifier_demande',
      { call_id: idAppel(), numero: e.numero },
      { description: '' },
    );
    expect(r.etat).toBe('arguments_invalides');
    expect(r.donnees['champs']).toEqual(['description']);
  });
});
