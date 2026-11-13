// Configuration du backend, lue dans les variables d'environnement et validée par Zod.
// Règle : aucun secret dans le code. Si une variable obligatoire manque, le serveur refuse de démarrer.
import { z } from 'zod';

const schemaConfig = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  HOTE: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  API_URL: z.string().url().default('http://localhost:4000'),
  APP_URL: z.string().url().default('http://localhost:3000'),

  DATABASE_URL: z.string().startsWith('postgres', 'doit commencer par postgresql://'),

  // Secrets : 32 caractères au minimum, générés par `pnpm initialiser`.
  AGENT_TOOLS_SECRET: z.string().min(32),
  JETON_CRENEAU_SECRET: z.string().min(32),
  JETON_MISSION_SECRET: z.string().min(32),
  SESSION_SECRET: z.string().min(32),
  // Clé AES-256-GCM : 32 octets encodés en base64 (44 caractères).
  CHIFFREMENT_CLE: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'doit contenir 32 octets en base64'),
  VOIX_WEBHOOK_SECRET: z.string().min(32),

  // ElevenLabs (facultatif tant que le compte n'existe pas). Le secret du webhook est fourni
  // par ElevenLabs quand on crée le webhook de fin d'appel.
  ELEVENLABS_WEBHOOK_SECRET: z.string().min(16).optional(),

  // Fournisseurs : « faux » = simulateur local, sans compte ni dépense.
  SMS_FOURNISSEUR: z.enum(['faux', 'twilio']).default('faux'),
  EMAIL_FOURNISSEUR: z.enum(['faux', 'brevo']).default('faux'),
  CALENDRIER_FOURNISSEUR: z.enum(['faux', 'google']).default('faux'),
  GEOCODAGE_FOURNISSEUR: z.enum(['faux', 'geoplateforme']).default('faux'),
  GEOCODAGE_URL: z.string().url().default('https://data.geopf.fr/geocodage'),

  // Dispatch (docs/MOTEUR_DISPATCH.md §10)
  DISPATCH_DELAI_URGENCE_MIN: z.coerce.number().int().positive().default(5),
  DISPATCH_DELAI_STANDARD_MIN: z.coerce.number().int().positive().default(15),
  DISPATCH_DELAI_LOINTAIN_MIN: z.coerce.number().int().positive().default(60),
  DISPATCH_MAX_PARTENAIRES: z.coerce.number().int().positive().default(4),

  // Rétention RGPD (jours)
  RETENTION_TRANSCRIPTIONS_JOURS: z.coerce.number().int().positive().default(90),
  RETENTION_FAUX_APPELS_JOURS: z.coerce.number().int().positive().default(30),
});

export type Config = z.infer<typeof schemaConfig>;

/** Erreur de configuration : ne contient que des NOMS de variables, jamais leurs valeurs. */
export class ErreurConfiguration extends Error {
  readonly variables: string[];

  constructor(variables: string[], details: string[]) {
    super(
      `Configuration invalide. Variables à corriger dans le fichier .env : ${details.join(' ; ')}`,
    );
    this.name = 'ErreurConfiguration';
    this.variables = variables;
  }
}

/** Valide les variables d'environnement. Les valeurs vides sont traitées comme absentes. */
export function chargerConfig(env: Record<string, string | undefined>): Config {
  const sansVides: Record<string, string> = {};
  for (const [cle, valeur] of Object.entries(env)) {
    if (valeur !== undefined && valeur.trim() !== '') sansVides[cle] = valeur;
  }

  const resultat = schemaConfig.safeParse(sansVides);
  if (!resultat.success) {
    const variables = [...new Set(resultat.error.issues.map((i) => String(i.path[0])))];
    const details = resultat.error.issues.map((i) => `${String(i.path[0])} (${i.message})`);
    throw new ErreurConfiguration(variables, details);
  }
  return resultat.data;
}
