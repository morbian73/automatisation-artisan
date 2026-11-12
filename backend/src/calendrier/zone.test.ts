import { describe, expect, it } from 'vitest';

import { distanceKm, estDansZone, type Position, type Zone } from './zone.ts';

const CHAMBERY: Position = { latitude: 45.5646, longitude: 5.9178 };
const AIX_LES_BAINS: Position = { latitude: 45.6886, longitude: 5.9153 };
const LYON: Position = { latitude: 45.764, longitude: 4.8357 };

const zone: Zone = { communes: ['73065'], centre: CHAMBERY, rayonKm: 20 };

describe('zone d’intervention (test 7 de TESTS.md)', () => {
  it('calcule une distance réaliste', () => {
    expect(distanceKm(CHAMBERY, AIX_LES_BAINS)).toBeGreaterThan(12);
    expect(distanceKm(CHAMBERY, AIX_LES_BAINS)).toBeLessThan(15);
    expect(distanceKm(CHAMBERY, LYON)).toBeGreaterThan(80);
    expect(distanceKm(CHAMBERY, CHAMBERY)).toBe(0);
  });

  it('accepte une commune de la liste, même sans position', () => {
    expect(estDansZone({ codeInsee: '73065' }, [zone])).toBe(true);
  });

  it('accepte une commune hors liste mais dans le rayon', () => {
    expect(estDansZone({ codeInsee: '73008', position: AIX_LES_BAINS }, [zone])).toBe(true);
  });

  it('refuse une commune hors liste et hors rayon', () => {
    expect(estDansZone({ codeInsee: '69123', position: LYON }, [zone])).toBe(false);
  });

  it('refuse une commune hors liste quand la position est inconnue', () => {
    expect(estDansZone({ codeInsee: '73008' }, [zone])).toBe(false);
  });

  it('refuse tout si aucune zone n’est déclarée', () => {
    expect(estDansZone({ codeInsee: '73065', position: CHAMBERY }, [])).toBe(false);
  });
});
