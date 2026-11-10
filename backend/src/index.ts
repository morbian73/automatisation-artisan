// Point d'entrée du backend : lit la configuration, se connecte à la base et écoute.
// En développement, on passe par `pnpm dev` (qui démarre aussi la base locale).
import { existsSync } from 'node:fs';
import path from 'node:path';

import { creerApp } from './app.ts';
import { creerBdd } from './bdd/client.ts';
import { chargerConfig, ErreurConfiguration, type Config } from './config.ts';

const fichierEnv = path.join(import.meta.dirname, '..', '..', '.env');
if (existsSync(fichierEnv)) process.loadEnvFile(fichierEnv);

let config: Config;
try {
  config = chargerConfig(process.env);
} catch (erreur) {
  if (erreur instanceof ErreurConfiguration) {
    // Message lisible, sans aucune valeur de variable.
    process.stderr.write(
      `\n${erreur.message}\nAstuce : lancez « pnpm initialiser » pour créer le fichier .env.\n\n`,
    );
    process.exit(1);
  }
  throw erreur;
}

const bdd = creerBdd(config.DATABASE_URL);
const app = creerApp({ config, bdd });

const arreter = async (): Promise<void> => {
  await app.close();
  await bdd.$disconnect();
  process.exit(0);
};
process.once('SIGINT', () => void arreter());
process.once('SIGTERM', () => void arreter());

await app.listen({ host: config.HOTE, port: config.PORT });
