import { runInNewContext } from 'node:vm';
import Fastify from 'fastify';
import { expect, it } from 'vitest';
import { enregistrerPageTableau } from './page.ts';

it('isole la démo des comptes réels et réinitialise les rappels à chaque visite', async () => {
  const app = Fastify();
  const production = Fastify();
  try {
    enregistrerPageTableau(app, true);
    enregistrerPageTableau(production);
    expect((await production.inject('/demo')).statusCode).toBe(404);
    const page = await app.inject('/demo');
    expect(page.headers['content-security-policy']).toContain("connect-src 'none'");
    const script = (await app.inject('/demo/exemples.js')).body;
    const exercise = `
      const invite = () => demoRequest('POST','/partenariats/invitations',{contact:demoContact,taux_commission:12});
      const result = [invite().ok, invite().ok, demoRequest('POST','/partenariats/montagne/accepter').ok];
      for (const action of ['accepter','suspendre','reprendre']) {
        demoRequest('POST','/partenariats/bains/' + action);
        result.push(demoRequest('GET','/partenariats').donnees.find(p => p.id === 'bains').statut);
      }
      result;
    `;
    expect(runInNewContext(script + exercise)).toEqual([
      true,
      false,
      false,
      'actif',
      'suspendu',
      'actif',
    ]);
    const count = "demoRequest('GET','/tableau-de-bord').donnees.demandes_a_rappeler";
    const declaration = `
      const path = '/rendez-vous/visite-passee/intervention';
      const invalid = demoRequest('POST', path, {statut:'realisee', montant_ht:'-15'});
      const saved = demoRequest('POST', path, {statut:'realisee', montant_ht:'180,50', paye:true});
      const duplicate = demoRequest('POST', path, {statut:'non_realisee'});
      const [past, future] = demoRequest('GET', '/rendez-vous').donnees;
      [invalid.ok, saved.ok, duplicate.ok, past.statut, past.intervention, future.statut];
    `;
    expect(runInNewContext(script + declaration)).toEqual([
      false,
      true,
      false,
      'termine',
      { statut: 'realisee', montant_ht_declare: '180.50', paye: true },
      'confirme',
    ]);
    expect(runInNewContext(script + ";demoRequest('PATCH','/demandes/fuite');" + count)).toBe(1);
    expect(runInNewContext(script + ';' + count)).toBe(2);
    const missionResponse = (decision: string) => `
      const path = '/propositions-demo/mission-attente';
      const before = demoRequest('GET', path).donnees;
      const smsBefore = before.sms_client;
      const clientBefore = before.client;
      const response = demoRequest('POST', path, {decision:${JSON.stringify(decision)}});
      const repeat = demoRequest('POST', path, {decision:'accepter'});
      const expired = demoRequest('POST', '/propositions-demo/mission-expiree', {decision:'accepter'});
      [clientBefore, smsBefore, response.donnees.reponse, response.donnees.sms_client?.destinataire.nom,
        repeat.ok, expired.ok, demoRequest('GET', '/propositions-demo/mission-expiree').donnees.sms_client,
        demoRequest('GET','/rendez-vous').donnees.some(v => v.id === 'mission-attente')];
    `;
    expect(runInNewContext(script + missionResponse('accepter'))).toEqual([
      null,
      undefined,
      'acceptee',
      'Maël Démo',
      false,
      false,
      undefined,
      true,
    ]);
    expect(runInNewContext(script + missionResponse('refuser'))).toEqual([
      null,
      undefined,
      'refusee',
      undefined,
      false,
      false,
      undefined,
      false,
    ]);
  } finally {
    await Promise.all([app.close(), production.close()]);
  }
});
