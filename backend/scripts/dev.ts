// Commande `pnpm dev` : démarre tout ce qu'il faut pour développer sur son poste.
// 1. la base PostgreSQL locale embarquée (si elle ne tourne pas déjà) ;
// 2. les migrations (création / mise à jour des tables) ;
// 3. le serveur backend, sur http://127.0.0.1:4000 par défaut.
// Arrêt : Ctrl + C dans le terminal.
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
if (!existsSync(fichierEnv)) {
  console.error('Fichier .env introuvable. Lancez d’abord : pnpm initialiser');
  process.exit(1);
}
process.loadEnvFile(fichierEnv);

const url = process.env['DATABASE_URL'] ?? '';
const acces = lireUrlBdd(url);
let bdd: BddLocale | undefined;
if (estLocale(acces) && !(await portOuvert(acces.hote, acces.port))) {
  console.log('Démarrage de la base de données locale…');
  bdd = await demarrerBddLocale(acces);
}

const arreterBdd = async (): Promise<void> => {
  if (bdd !== undefined) {
    console.log('\nArrêt de la base de données locale…');
    await bdd.arreter();
    bdd = undefined;
  }
};

console.log('Mise à jour des tables…');
const migration = spawnSync('pnpm exec prisma migrate deploy', {
  cwd: path.join(RACINE_PROJET, 'backend'),
  stdio: 'inherit',
  shell: true,
});
if (migration.status !== 0) {
  await arreterBdd();
  process.exit(1);
}

// Ctrl + C : on arrête la base proprement avant de quitter.
process.once('SIGINT', () => void arreterBdd().then(() => process.exit(0)));
process.once('SIGTERM', () => void arreterBdd().then(() => process.exit(0)));

await import('../src/index.ts');
