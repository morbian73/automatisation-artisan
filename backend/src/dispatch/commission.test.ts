import { describe, expect, it } from 'vitest';

import {
  calculerCommissionCentimes,
  centimesVersEuros,
  eurosVersCentimes,
  transitionCommissionPermise,
} from './commission.ts';

describe('commission (test 10 de TESTS.md)', () => {
  it('convertit les euros en centimes', () => {
    expect(eurosVersCentimes('250')).toBe(25000);
    expect(eurosVersCentimes('123,45')).toBe(12345);
    expect(eurosVersCentimes(99.9)).toBe(9990);
    expect(() => eurosVersCentimes('-5')).toThrow();
    expect(() => eurosVersCentimes('abc')).toThrow();
    expect(() => eurosVersCentimes('1.234')).toThrow();
    expect(centimesVersEuros(12345)).toBe('123.45');
    expect(centimesVersEuros(5)).toBe('0.05');
  });

  it('calcule taux × montant HT, arrondi au centime', () => {
    expect(calculerCommissionCentimes(25000, 10)).toBe(2500); // 250 € × 10 % = 25 €
    expect(calculerCommissionCentimes(12345, 10)).toBe(1235); // 12,345 € → 12,35 €
    expect(calculerCommissionCentimes(12344, 10)).toBe(1234); // 12,344 € → 12,34 €
    expect(calculerCommissionCentimes(9999, 12.5)).toBe(1250); // 12,49875 € → 12,50 €
    expect(calculerCommissionCentimes(0, 10)).toBe(0);
    expect(calculerCommissionCentimes(25000, 0)).toBe(0);
  });

  it('refuse les valeurs invalides', () => {
    expect(() => calculerCommissionCentimes(-1, 10)).toThrow();
    expect(() => calculerCommissionCentimes(100.5, 10)).toThrow();
    expect(() => calculerCommissionCentimes(100, 101)).toThrow();
    expect(() => calculerCommissionCentimes(100, Number.NaN)).toThrow();
  });

  it('n’autorise que les transitions prévues', () => {
    expect(transitionCommissionPermise('prevue', 'due')).toBe(true);
    expect(transitionCommissionPermise('due', 'payee')).toBe(true);
    expect(transitionCommissionPermise('prevue', 'annulee')).toBe(true);
    expect(transitionCommissionPermise('prevue', 'payee')).toBe(false);
    expect(transitionCommissionPermise('payee', 'due')).toBe(false);
    expect(transitionCommissionPermise('annulee', 'prevue')).toBe(false);
  });
});
