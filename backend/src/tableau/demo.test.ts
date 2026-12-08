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
    expect(runInNewContext(script + ";demoRequest('PATCH','/demandes/fuite');" + count)).toBe(1);
    expect(runInNewContext(script + ';' + count)).toBe(2);
  } finally {
    await Promise.all([app.close(), production.close()]);
  }
});
