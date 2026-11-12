import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { creerBanc, type Banc } from './test-utils.ts';

let banc: Banc;
beforeAll(async () => {
  banc = await creerBanc();
});
afterAll(() => banc.fermer());

describe('GET /sante (tâche 1.03)', () => {
  it('répond 200 quand le serveur et la base fonctionnent', async () => {
    const reponse = await banc.app.inject({ method: 'GET', url: '/sante' });
    expect(reponse.statusCode).toBe(200);
    expect(reponse.json()).toEqual({
      statut: 'ok',
      fuseau: 'Europe/Paris',
      base_de_donnees: 'ok',
    });
  });

  it('répond 404 sur une route inconnue', async () => {
    const reponse = await banc.app.inject({ method: 'GET', url: '/inconnu' });
    expect(reponse.statusCode).toBe(404);
  });

  it('répond 400 sur un JSON invalide', async () => {
    const reponse = await banc.app.inject({
      method: 'POST',
      url: '/agent/tools/debut_appel',
      headers: { 'content-type': 'application/json' },
      payload: '{pas du json',
    });
    expect(reponse.statusCode).toBe(400);
  });
});
