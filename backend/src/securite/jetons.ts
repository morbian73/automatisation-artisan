// Jetons signés (HMAC-SHA256) : le backend les émet, l'agent vocal ne peut ni les inventer ni les modifier.
// Format : <charge en base64url>.<signature en base64url>
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import type { z } from 'zod';

function signature(charge: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(charge).digest();
}

export function signerJeton(charge: Record<string, unknown>, secret: string): string {
  const corps = Buffer.from(JSON.stringify(charge), 'utf8').toString('base64url');
  return `${corps}.${signature(corps, secret).toString('base64url')}`;
}

export type ResultatJeton<T> =
  { ok: true; charge: T } | { ok: false; raison: 'invalide' | 'expire' };

/**
 * Vérifie la signature, le format (schéma Zod) et l'expiration.
 * La charge doit contenir `exp` : date d'expiration en millisecondes depuis 1970.
 */
export function verifierJeton<T extends { exp: number }>(
  jeton: string,
  secret: string,
  schema: z.ZodType<T>,
  maintenantMs: number,
): ResultatJeton<T> {
  const [corps, sig, ...reste] = jeton.split('.');
  if (corps === undefined || sig === undefined || reste.length > 0) {
    return { ok: false, raison: 'invalide' };
  }

  const attendue = signature(corps, secret);
  const recue = Buffer.from(sig, 'base64url');
  if (recue.length !== attendue.length || !timingSafeEqual(recue, attendue)) {
    return { ok: false, raison: 'invalide' };
  }

  let brut: unknown;
  try {
    brut = JSON.parse(Buffer.from(corps, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, raison: 'invalide' };
  }
  const analyse = schema.safeParse(brut);
  if (!analyse.success) return { ok: false, raison: 'invalide' };
  if (analyse.data.exp <= maintenantMs) return { ok: false, raison: 'expire' };
  return { ok: true, charge: analyse.data };
}

/** Jeton aléatoire à usage unique (liens de mission, liens magiques). On ne stocke que son hash. */
export function genererJetonAleatoire(): string {
  return randomBytes(32).toString('base64url');
}

export function hacherJeton(jeton: string): string {
  return createHash('sha256').update(jeton).digest('hex');
}

/** Comparaison en temps constant de deux secrets (évite les attaques par mesure du temps). */
export function secretsEgaux(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}
