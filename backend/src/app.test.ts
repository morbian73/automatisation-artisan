import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { creerBanc, type Banc } from './test-utils.ts';
import { creerApp } from './app.ts';

let banc: Banc;
beforeAll(async () => {
  banc = await creerBanc();
});
afterAll(() => banc.fermer());

describe('GET /sante (tâche 1.03)', () => {
  it('ferme la démo et les notifications en production et garde les URL personnelles hors des journaux', async () => {
    const logs: string[] = [];
    const prod = creerApp(
      { ...banc.deps, config: { ...banc.deps.config, NODE_ENV: 'production', LOG_LEVEL: 'info' } },
      {
        write: (line) => {
          logs.push(line);
        },
      },
    );
    const marker = 'valeur-fictive-confidentielle';
    try {
      for (const url of ['/demo', '/dev/notifications', '/inconnue/' + marker]) {
        const response = await prod.inject(url);
        expect(response.statusCode).toBe(404);
        expect(response.body).not.toContain(marker);
      }
      expect((await prod.inject('/auth/callback?jeton=' + marker)).statusCode).toBe(410);
      expect(
        (await prod.inject({ url: '/m/' + marker, headers: { cookie: marker } })).statusCode,
      ).toBe(404);
      expect(logs.join('')).toContain('/auth/callback');
      expect(logs.join('')).not.toContain(marker);
    } finally {
      await prod.close();
    }
  });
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
