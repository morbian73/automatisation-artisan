import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { creerBanc, numeroFictif, type Banc } from '../test-utils.ts';
import { chargerScenarios, correspond, jouerScenario } from './scenarios.ts';

const DOSSIER = path.join(import.meta.dirname, '..', '..', '..', 'tests', 'scenarios-appels');
const scenarios = chargerScenarios(DOSSIER);

let banc: Banc;
beforeAll(async () => {
  banc = await creerBanc();
});
afterAll(() => banc.fermer());

describe('banc d’appels simulés (tâche 1.12, scénarios de TESTS.md §3)', () => {
  it('attribue des numéros successifs dans le bloc du worker', () => {
    const fixe = numeroFictif();
    const mobile = numeroFictif(true);
    const suivant = numeroFictif();
    const premier = Number(fixe.slice(-6));
    const workerId = Number(process.env['VITEST_WORKER_ID']);
    expect(Math.floor((premier - 500_000) / 1_000)).toBe(workerId);
    expect(fixe).toMatch(/^\+33465\d{6}$/);
    expect(mobile).toBe(`+33639${String(premier + 1)}`);
    expect(suivant).toBe(`+33465${String(premier + 2)}`);
  });

  it('couvre les scénarios normaux, urgents et pièges', () => {
    const ids = scenarios.map((s) => s.id);
    for (const attendu of ['N1', 'N6', 'N8', 'U1', 'U2', 'U6', 'P01', 'P02', 'P09', 'P11']) {
      expect(ids).toContain(attendu);
    }
    expect(scenarios.length).toBeGreaterThanOrEqual(25);
  });

  // Les scénarios se jouent l'un après l'autre (ils partagent l'horloge du banc).
  it.each(scenarios.map((s) => [s.id, s.titre, s] as const))('%s — %s', async (_id, _titre, s) => {
    const resultat = await jouerScenario(banc, s);
    expect(resultat.echecs).toEqual([]);
  });
});

describe('comparaison partielle utilisée par le banc', () => {
  it('accepte un sous-ensemble et refuse une différence', () => {
    expect(correspond({ a: 1 }, { a: 1, b: 2 })).toBe(true);
    expect(correspond({ a: { b: null } }, { a: { b: null, c: 3 } })).toBe(true);
    expect(correspond({ a: 2 }, { a: 1 })).toBe(false);
    expect(correspond({ a: [1, 2] }, { a: [1] })).toBe(false);
    expect(correspond({ a: 1 }, null)).toBe(false);
  });
});
