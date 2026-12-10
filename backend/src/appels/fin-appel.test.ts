import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { creerBanc, idAppel, type Banc } from '../test-utils.ts';
import { determinerIssue } from './fin-appel.ts';

let banc: Banc;
beforeAll(async () => {
  banc = await creerBanc();
});
afterAll(() => banc.fermer());

const faits = (
  outils: [string, string][],
  demandeExiste = true,
  transcriptionVide = false,
): Parameters<typeof determinerIssue>[0] => ({
  outils: outils.map(([nom, etat]) => ({ nom, etat })),
  demandeExiste,
  transcriptionVide,
  raisonFin: undefined,
});

describe('issue d’un appel (fonction pure)', () => {
  it('RDV confirmé → rdv ; sans « confirme », jamais rdv', () => {
    expect(determinerIssue(faits([['reserver_creneau', 'confirme']]))).toBe('rdv');
    expect(determinerIssue(faits([['reserver_creneau', 'indisponible']]))).toBe('abandon');
  });
  it('mission, message, transfert, hors sujet, faux appel, erreur', () => {
    expect(determinerIssue(faits([['chercher_partenaire', 'recherche_lancee']]))).toBe('mission');
    expect(
      determinerIssue(
        faits([
          ['transferer_artisan', 'ok'],
          ['prendre_message', 'ok'],
        ]),
      ),
    ).toBe('message');
    expect(determinerIssue(faits([['transferer_artisan', 'ok']]))).toBe('transfert');
    expect(determinerIssue(faits([['qualifier_demande', 'hors_sujet']], false))).toBe('hors_sujet');
    expect(determinerIssue(faits([['debut_appel', 'ok']], false, true))).toBe('faux_appel');
    expect(determinerIssue(faits([['verifier_disponibilite', 'erreur']]))).toBe('erreur');
  });
});

describe('webhook de fin d’appel (tâches 1.08 et 1.09)', () => {
  it('refuse une signature absente ou fausse (401)', async () => {
    const reponse = await banc.app.inject({
      method: 'POST',
      url: '/webhooks/voix/faux',
      headers: { 'content-type': 'application/json', 'x-webhook-signature': 'sha256=0000' },
      payload: JSON.stringify({ type: 'fin_appel', call_id: 'x' }),
    });
    expect(reponse.statusCode).toBe(401);
  });

  it('stocke la transcription, le résumé structuré et prévient l’artisan par SMS et e-mail', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: '+33639000666' };
    await banc.outil('debut_appel', appel);
    await banc.outil('qualifier_demande', appel, {
      description: 'Mon chauffe-eau électrique ne chauffe plus',
    });
    await banc.outil('prendre_message', appel, {
      client: { nom: 'Mme Blanc' },
      commune: 'Aix-les-Bains',
      message: 'Chauffe-eau en panne depuis hier',
    });

    const fin = await banc.finAppel({
      call_id: appel.call_id,
      duree_s: 95,
      transcription: [
        { role: 'agent', texte: 'Bonjour, vous êtes bien chez Plomberie Test.' },
        { role: 'client', texte: 'Mon chauffe-eau ne chauffe plus.' },
      ],
      raison_fin: 'termine_agent',
      cout_eur: 0.42,
    });
    expect(fin.statusCode).toBe(200);
    expect(fin.corps).toMatchObject({ etat: 'traite', issue: 'message' });

    const enBase = await banc.bdd.appel.findUniqueOrThrow({
      where: { fournisseur_call_id: appel.call_id },
    });
    expect(enBase.issue).toBe('message');
    expect(enBase.duree_s).toBe(95);
    expect(enBase.transcription).toContain('client : Mon chauffe-eau ne chauffe plus.');
    expect(enBase.resume).toMatchObject({
      issue: 'message',
      categorie_code: 'chauffe_eau',
      urgence: false,
      client: { nom: 'Mme Blanc', telephone: '+33639000666' },
      commune: 'Aix-les-Bains',
    });

    const sms = banc.deps.sms.envoyes.filter((s) => s.destinataire === e.mobile);
    expect(sms).toHaveLength(1);
    expect(sms[0]?.texte).toContain('message à rappeler');
    expect(sms[0]?.texte).toContain('Mme Blanc 06 39 00 06 66');
    const notifications = await banc.bdd.notification.findMany({
      where: { entreprise_id: e.entreprise_id },
    });
    expect(notifications.map((n) => `${n.canal}:${n.statut}`).sort()).toEqual([
      'email:envoyee',
      'sms:envoyee',
    ]);

    // Webhook rejoué : aucun doublon.
    const rejoue = await banc.finAppel({ call_id: appel.call_id, duree_s: 95 });
    expect(rejoue.corps).toMatchObject({ etat: 'deja_traite', issue: 'message' });
    expect(banc.deps.sms.envoyes.filter((s) => s.destinataire === e.mobile)).toHaveLength(1);
  });

  it('scénario P1 : le client raccroche après avoir expliqué son besoin → demande à rappeler', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: null };
    await banc.outil('qualifier_demande', appel, { description: 'Fuite sous le lavabo' });
    const fin = await banc.finAppel({
      call_id: appel.call_id,
      raison_fin: 'raccroche_client',
      transcription: 'client : j’ai une fuite… (raccroche)',
      donnees_collectees: { nom: 'M. Roux', telephone: '06 39 00 07 77' },
    });
    expect(fin.corps).toMatchObject({ issue: 'abandon' });
    const demande = await banc.bdd.demande.findFirstOrThrow({
      where: { entreprise_id: e.entreprise_id },
      include: { client: true },
    });
    expect(demande.statut).toBe('a_rappeler');
    expect(demande.etiquette).toBe('appel_interrompu');
    expect(demande.client).toMatchObject({ nom: 'M. Roux', telephone: '+33639000777' });
    expect(banc.deps.sms.envoyes.find((s) => s.destinataire === e.mobile)?.texte).toContain(
      'appel interrompu',
    );
  });

  it.each([
    { raison: 'silence', transcription: '', issue: 'faux_appel', notifications: [] },
    {
      raison: 'raccroche_client',
      transcription: 'client : j’ai une fuite sous l’évier…',
      issue: 'abandon',
      notifications: ['email:envoyee', 'sms:envoyee'],
    },
  ])('crée un seul appel après deux fins simultanées : $raison', async (cas) => {
    const e = await banc.entreprise();
    const charge = {
      call_id: idAppel('fin-concurrente'),
      numero_appele: e.numero,
      numero_appelant: '+33639000777',
      raison_fin: cas.raison,
      transcription: cas.transcription,
      duree_s: 22,
    };
    const fins = await Promise.all([banc.finAppel(charge), banc.finAppel(charge)]);
    const appels = await banc.bdd.appel.findMany({ where: { entreprise_id: e.entreprise_id } });
    expect(appels).toHaveLength(1);
    for (const fin of fins) {
      expect(fin.statusCode).toBe(200);
      expect(fin.corps).toMatchObject({ appel_id: appels[0]?.id, issue: cas.issue });
    }
    expect(await banc.bdd.rendezVous.count({ where: { entreprise_id: e.entreprise_id } })).toBe(0);
    expect(await banc.bdd.evenementAgendaLocal.count({ where: { artisan_id: e.artisan_id } })).toBe(
      0,
    );
    const notifications = await banc.bdd.notification.findMany({
      where: { entreprise_id: e.entreprise_id },
    });
    expect(notifications.map((n) => `${n.canal}:${n.statut}`).sort()).toEqual(cas.notifications);
    const messages = banc.deps.sms.envoyes.filter(
      (s) => s.destinataire === e.mobile || s.destinataire === charge.numero_appelant,
    );
    expect(messages.map((s) => s.destinataire)).toEqual(cas.notifications.length ? [e.mobile] : []);
  });

  it('scénario P6 : démarchage → noté, e-mail seulement, pas de SMS', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero };
    const q = await banc.outil('qualifier_demande', appel, {
      description: 'Nous proposons des panneaux solaires à prix réduit',
    });
    expect(q.etat).toBe('demarchage');
    await banc.finAppel({ call_id: appel.call_id, transcription: 'client : panneaux solaires…' });
    const demande = await banc.bdd.demande.findFirstOrThrow({
      where: { entreprise_id: e.entreprise_id },
    });
    expect(demande.etiquette).toBe('demarchage');
    const notifications = await banc.bdd.notification.findMany({
      where: { entreprise_id: e.entreprise_id },
    });
    expect(notifications.map((n) => n.canal)).toEqual(['email']);
  });

  it('une panne du fournisseur SMS est enregistrée sans faire échouer le webhook', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero };
    await banc.outil('prendre_message', appel, {
      message: 'Rappelez-moi pour un robinet qui goutte',
    });
    banc.deps.sms.enPanne = true;
    const fin = await banc.finAppel({ call_id: appel.call_id, transcription: 'client : …' });
    banc.deps.sms.enPanne = false;
    expect(fin.statusCode).toBe(200);
    const sms = await banc.bdd.notification.findFirstOrThrow({
      where: { entreprise_id: e.entreprise_id, canal: 'sms' },
    });
    expect(sms.statut).toBe('echec');
  });

  it('ignore un appel inconnu et refuse une charge invalide', async () => {
    const charge = { call_id: idAppel() };
    const fins = await Promise.all([banc.finAppel(charge), banc.finAppel(charge)]);
    for (const fin of fins) {
      expect(fin).toEqual({ statusCode: 200, corps: { etat: 'appel_inconnu' } });
    }
    expect(await banc.bdd.appel.count({ where: { fournisseur_call_id: charge.call_id } })).toBe(0);
    expect((await banc.finAppel({ call_id: '' })).statusCode).toBe(400);
  });
});
