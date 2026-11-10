// Commande `pnpm db:migrate` : crée ou met à jour les tables de la base de données.
// 1. Lit DATABASE_URL dans le fichier .env (créé par `pnpm initialiser`).
// 2. Si la base est locale et éteinte, démarre le PostgreSQL embarqué le temps de l'opération.
// 3. Applique les migrations Prisma (dossier backend/prisma/migrations).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

import {
  demarrerBddLocale,
  estLocale,
  lireUrlBdd,
  portOuvert,
  RACINE_PROJET,
  type BddLocale,
} from './bdd-locale.ts';

const fichierEnv = path.join(RACINE_PROJET, '.env');
if (existsSync(fichierEnv)) process.loadEnvFile(fichierEnv);

const url = process.env['DATABASE_URL'];
if (url === undefined || url === '') {
  console.error('DATABASE_URL est absente. Lancez d’abord : pnpm initialiser');
  process.exit(1);
}

/** Lance la commande Prisma dans le dossier backend et renvoie son code de sortie. */
export function prisma(args: string[]): number {
  const resultat = spawnSync(['pnpm', 'exec', 'prisma', ...args].join(' '), {
    cwd: path.join(RACINE_PROJET, 'backend'),
    stdio: 'inherit',
    shell: true,
  });
  return resultat.status ?? 1;
}

const acces = lireUrlBdd(url);
let bdd: BddLocale | undefined;
if (estLocale(acces) && !(await portOuvert(acces.hote, acces.port))) {
  console.log('Démarrage de la base de données locale…');
  bdd = await demarrerBddLocale(acces);
}

// `pnpm db:migrate -- dev --name xxx` permet de créer une nouvelle migration (développeur).
const supplement = process.argv.slice(2).filter((a) => a !== '--');
const code = prisma(supplement.length > 0 ? ['migrate', ...supplement] : ['migrate', 'deploy']);

if (bdd !== undefined) await bdd.arreter();
if (code === 0) console.log('Base de données à jour.');
process.exit(code);
