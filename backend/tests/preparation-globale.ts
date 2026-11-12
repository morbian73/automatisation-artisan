// Préparation des tests (exécutée une fois avant tous les tests) :
// démarre un PostgreSQL embarqué TEMPORAIRE, y applique les migrations, puis l'efface à la fin.
// Les tests ne touchent donc jamais la base de développement.
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import pg from 'pg';
import type { TestProject } from 'vitest/node';

import { demarrerBddLocale, portLibre, RACINE_PROJET } from '../scripts/bdd-locale.ts';
import { creerBdd } from '../src/bdd/client.ts';
import { semerReferentiel } from '../src/bdd/seed.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    urlBdd: string;
  }
}

const DOSSIER_MIGRATIONS = path.join(RACINE_PROJET, 'backend', 'prisma', 'migrations');

export async function appliquerMigrations(url: string): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const dossiers = readdirSync(DOSSIER_MIGRATIONS, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    for (const dossier of dossiers) {
      const sql = readFileSync(path.join(DOSSIER_MIGRATIONS, dossier, 'migration.sql'), 'utf8');
      await client.query(sql);
    }
  } finally {
    await client.end();
  }
}

export default async function preparation(projet: TestProject): Promise<() => Promise<void>> {
  const dossier = mkdtempSync(path.join(tmpdir(), 'secretaire-tests-'));
  const acces = {
    hote: '127.0.0.1',
    port: await portLibre(),
    utilisateur: 'tests',
    motDePasse: randomBytes(12).toString('hex'),
    base: 'secretaire_tests',
  };
  const bdd = await demarrerBddLocale(acces, path.join(dossier, 'donnees'), false);
  const url = `postgresql://${acces.utilisateur}:${acces.motDePasse}@${acces.hote}:${String(acces.port)}/${acces.base}`;
  await appliquerMigrations(url);
  // Référentiel (métiers, catégories) : une seule fois, avant tous les tests.
  const client = creerBdd(url);
  await semerReferentiel(client);
  await client.$disconnect();
  projet.provide('urlBdd', url);

  return async () => {
    await bdd.arreter();
    rmSync(dossier, { recursive: true, force: true });
  };
}
