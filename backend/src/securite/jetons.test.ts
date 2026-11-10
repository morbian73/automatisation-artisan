import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  genererJetonAleatoire,
  hacherJeton,
  secretsEgaux,
  signerJeton,
  verifierJeton,
} from './jetons.ts';

const SECRET = 'secret-de-test-uniquement-0123456789abcdef';
const schema = z.object({ artisan: z.string(), exp: z.number() });

describe('jetons signés', () => {
  it('accepte un jeton valide et non expiré', () => {
    const jeton = signerJeton({ artisan: 'a1', exp: 2000 }, SECRET);
    expect(verifierJeton(jeton, SECRET, schema, 1000)).toEqual({
      ok: true,
      charge: { artisan: 'a1', exp: 2000 },
    });
  });

  it('refuse un jeton expiré', () => {
    const jeton = signerJeton({ artisan: 'a1', exp: 2000 }, SECRET);
    expect(verifierJeton(jeton, SECRET, schema, 2000)).toEqual({ ok: false, raison: 'expire' });
  });

  it('refuse un jeton falsifié (charge modifiée, mauvaise clé, format cassé)', () => {
    const jeton = signerJeton({ artisan: 'a1', exp: 2000 }, SECRET);
    const [, sig] = jeton.split('.');
    const faux = Buffer.from(JSON.stringify({ artisan: 'a2', exp: 9999 })).toString('base64url');

    expect(verifierJeton(`${faux}.${sig ?? ''}`, SECRET, schema, 1000).ok).toBe(false);
    expect(verifierJeton(jeton, 'une-autre-cle-de-test-0123456789', schema, 1000).ok).toBe(false);
    expect(verifierJeton('nimporte-quoi', SECRET, schema, 1000).ok).toBe(false);
    expect(verifierJeton('', SECRET, schema, 1000).ok).toBe(false);
  });

  it('refuse une charge qui ne respecte pas le schéma', () => {
    const jeton = signerJeton({ autre: true, exp: 2000 }, SECRET);
    expect(verifierJeton(jeton, SECRET, schema, 1000)).toEqual({ ok: false, raison: 'invalide' });
  });
});

describe('jetons aléatoires', () => {
  it('génère des jetons différents et un hash stable', () => {
    const a = genererJetonAleatoire();
    const b = genererJetonAleatoire();
    expect(a).not.toBe(b);
    expect(hacherJeton(a)).toBe(hacherJeton(a));
    expect(hacherJeton(a)).not.toBe(a);
    expect(hacherJeton(a)).toHaveLength(64);
  });

  it('compare deux secrets', () => {
    expect(secretsEgaux('abc', 'abc')).toBe(true);
    expect(secretsEgaux('abc', 'abd')).toBe(false);
    expect(secretsEgaux('abc', 'abcd')).toBe(false);
  });
});
