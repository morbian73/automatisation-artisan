// Numéros de téléphone : normalisation au format E.164 (+33612345678). Fonctions PURES.

/**
 * Accepte « 06 12 34 56 78 », « 06.12.34.56.78 », « +33 6 12 34 56 78 », « 0033612345678 ».
 * Renvoie `null` si le numéro n'est pas un numéro français ou international plausible.
 */
export function normaliserTelephone(saisie: string | null | undefined): string | null {
  if (saisie === null || saisie === undefined) return null;
  let n = saisie.replace(/[\s.\-()]/g, '');
  if (n.startsWith('00')) n = `+${n.slice(2)}`;
  if (/^0[1-9]\d{8}$/.test(n)) return `+33${n.slice(1)}`;
  if (/^\+33[1-9]\d{8}$/.test(n)) return n;
  if (/^\+330[1-9]\d{8}$/.test(n)) return `+33${n.slice(4)}`;
  if (/^\+(?!33)[1-9]\d{7,14}$/.test(n)) return n;
  return null;
}

/** « +33612345678 » → « 06 12 34 56 78 » (pour les messages lus ou écrits à un humain). */
export function formaterTelephone(e164: string): string {
  const m = /^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(e164);
  if (m === null) return e164;
  return `0${m[1] ?? ''} ${m[2] ?? ''} ${m[3] ?? ''} ${m[4] ?? ''} ${m[5] ?? ''}`;
}

export function estMobileFrancais(e164: string): boolean {
  return /^\+33[67]\d{8}$/.test(e164);
}
