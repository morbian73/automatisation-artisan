// Masquage des données personnelles avant écriture dans les logs (CLAUDE.md, règle 3).

/** « +33612345678 » → « +336******78 ». Garde juste de quoi reconnaître un numéro en débogage. */
export function masquerTelephone(telephone: string | null | undefined): string {
  if (telephone === null || telephone === undefined || telephone === '') return '(aucun)';
  if (telephone.length <= 6) return '*'.repeat(telephone.length);
  return `${telephone.slice(0, 4)}${'*'.repeat(telephone.length - 6)}${telephone.slice(-2)}`;
}

/** « jean.dupont@exemple.fr » → « j***@exemple.fr ». */
export function masquerEmail(email: string | null | undefined): string {
  if (email === null || email === undefined || email === '') return '(aucun)';
  const [local, domaine] = email.split('@');
  if (local === undefined || domaine === undefined) return '***';
  return `${local.slice(0, 1)}***@${domaine}`;
}

/** Remplace dans un texte libre tout ce qui ressemble à un numéro de téléphone. */
export function masquerTelephonesDansTexte(texte: string): string {
  return texte.replace(/(?:\+\d{1,3}|0)[\s.-]?\d(?:[\s.-]?\d{2}){4}/g, '[téléphone masqué]');
}

/** Chemins masqués automatiquement par le journal de Fastify (pino `redact`). */
export const CHEMINS_SENSIBLES: string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-agent-secret"]',
  'req.headers["x-webhook-signature"]',
  '*.telephone',
  '*.numero_appelant',
  '*.adresse',
  '*.nom',
  '*.email',
  '*.transcription',
  '*.description',
  '*.message',
];
