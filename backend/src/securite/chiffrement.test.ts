import { randomBytes } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { chiffrer, dechiffrer } from './chiffrement.ts';

const cle = randomBytes(32).toString('base64');

describe('chiffrement AES-256-GCM', () => {
  it('chiffre puis déchiffre', () => {
    const chiffre = chiffrer('jeton-oauth-de-test', cle);
    expect(chiffre).not.toContain('jeton-oauth-de-test');
    expect(dechiffrer(chiffre, cle)).toBe('jeton-oauth-de-test');
  });

  it('produit un résultat différent à chaque appel (IV aléatoire)', () => {
    expect(chiffrer('abc', cle)).not.toBe(chiffrer('abc', cle));
  });

  it('refuse une mauvaise clé ou une donnée modifiée', () => {
    const chiffre = chiffrer('abc', cle);
    expect(() => dechiffrer(chiffre, randomBytes(32).toString('base64'))).toThrow();
    const parties = chiffre.split('.');
    parties[3] = Buffer.from('autre').toString('base64url');
    expect(() => dechiffrer(parties.join('.'), cle)).toThrow();
    expect(() => dechiffrer('pas-un-chiffre', cle)).toThrow();
  });

  it('refuse une clé de mauvaise taille', () => {
    expect(() => chiffrer('abc', Buffer.from('trop-court').toString('base64'))).toThrow();
  });
});
