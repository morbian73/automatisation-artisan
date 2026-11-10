// Crée (ou complète) le fichier .env local avec des secrets ALÉATOIRES générés sur ce poste.
// Rien n'est envoyé nulle part et .env n'est jamais versionné (voir .gitignore).
// Lancer : pnpm initialiser
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const cheminEnv = resolve(import.meta.dirname, '..', '.env');

const hex = (octets: number): string => randomBytes(octets).toString('hex');

/** Valeurs par défaut du développement local. Les secrets sont tirés au hasard à chaque création. */
function valeursParDefaut(): Record<string, string> {
  return {
    NODE_ENV: 'development',
    PORT: '4000',
    API_URL: 'http://localhost:4000',
    APP_URL: 'http://localhost:3000',
    LOG_LEVEL: 'info',
    // Base PostgreSQL embarquée, accessible uniquement depuis ce poste (127.0.0.1).
    DATABASE_URL: `postgresql://secretaire:${hex(16)}@127.0.0.1:54329/secretaire_ia`,
    AGENT_TOOLS_SECRET: hex(32),
    JETON_CRENEAU_SECRET: hex(32),
    JETON_MISSION_SECRET: hex(32),
    SESSION_SECRET: hex(32),
    CHIFFREMENT_CLE: randomBytes(32).toString('base64'),
    VOIX_WEBHOOK_SECRET: hex(32),
    SMS_FOURNISSEUR: 'faux',
    EMAIL_FOURNISSEUR: 'faux',
    CALENDRIER_FOURNISSEUR: 'faux',
    GEOCODAGE_FOURNISSEUR: 'faux',
  };
}

function clesPresentes(contenu: string): Set<string> {
  const cles = new Set<string>();
  for (const ligne of contenu.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(ligne);
    if (m?.[1] !== undefined && (m[2] ?? '').trim() !== '') cles.add(m[1]);
  }
  return cles;
}

const existant = existsSync(cheminEnv) ? readFileSync(cheminEnv, 'utf8') : '';
const presentes = clesPresentes(existant);
const ajouts = Object.entries(valeursParDefaut()).filter(([cle]) => !presentes.has(cle));

if (ajouts.length === 0) {
  process.stdout.write('.env est déjà complet : rien à faire.\n');
} else {
  const entete =
    existant === ''
      ? '# Fichier local généré par `pnpm initialiser`. NE JAMAIS le partager ni le versionner.\n'
      : existant.endsWith('\n')
        ? ''
        : '\n';
  const lignes = ajouts.map(([cle, valeur]) => `${cle}=${valeur}`).join('\n');
  writeFileSync(cheminEnv, `${existant}${entete}${lignes}\n`, { encoding: 'utf8', mode: 0o600 });
  // On n'affiche que les NOMS des variables, jamais leurs valeurs.
  process.stdout.write(
    `.env mis à jour. Variables ajoutées : ${ajouts.map(([cle]) => cle).join(', ')}\n`,
  );
}
