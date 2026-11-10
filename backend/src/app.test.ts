import { afterAll, describe, expect, it } from 'vitest';

import { creerApp } from './app.ts';
import { creerBdd } from './bdd/client.ts';
import { configDeTest } from './test-utils.ts';

const config = configDeTest();
const bdd = creerBdd(config.DATABASE_URL);
const app = creerApp({ config, bdd });

afterAll(async () => {
  await app.close();
  await bdd.$disconnect();
});

describe('GET /sante (tâche 1.03)', () => {
  it('répond 200 quand le serveur et la base fonctionnent', async () => {
    const reponse = await app.inject({ method: 'GET', url: '/sante' });
    expect(reponse.statusCode).toBe(200);
    expect(reponse.json()).toEqual({
      statut: 'ok',
      fuseau: 'Europe/Paris',
      base_de_donnees: 'ok',
    });
  });

  it('répond 404 sur une route inconnue', async () => {
    const reponse = await app.inject({ method: 'GET', url: '/inconnu' });
    expect(reponse.statusCode).toBe(404);
  });
});
