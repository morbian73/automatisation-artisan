// Configuration de Prisma (outil de base de données). L'adresse de la base vient de la
// variable d'environnement DATABASE_URL, lue dans le fichier .env à la racine du projet.
import { existsSync } from 'node:fs';
import path from 'node:path';

import { defineConfig } from 'prisma/config';

const fichierEnv = path.join(import.meta.dirname, '..', '.env');
if (existsSync(fichierEnv)) process.loadEnvFile(fichierEnv);

export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  migrations: { path: path.join('prisma', 'migrations') },
  datasource: { url: process.env['DATABASE_URL'] ?? '' },
});
