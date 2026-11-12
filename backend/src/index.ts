// Point d'entrée du backend : lit la configuration, se connecte à la base et écoute.
// En développement, on passe par `pnpm dev` (qui démarre aussi la base locale).
import { existsSync } from 'node:fs';
import path from 'node:path';

import { creerApp } from './app.ts';
import { creerBdd } from './bdd/client.ts';
import { semerDemo, semerReferentiel } from './bdd/seed.ts';
import { AgendaLocal } from './calendrier/agenda.ts';
import { horlogeSysteme } from './commun/horloge.ts';
import { chargerConfig, ErreurConfiguration, type Config } from './config.ts';
import type { Dependances } from './dependances.ts';
import { creerFournisseurEmail, creerFournisseurSms } from './fournisseurs/messagerie.ts';
import { creerGeocodeur } from './geocodage/geocodeur.ts';
import { demarrerPlanificateur, type Planificateur } from './taches/planificateur.ts';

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

if (config.CALENDRIER_FOURNISSEUR !== 'faux') {
  process.stderr.write(
    '\nCALENDRIER_FOURNISSEUR=google n’est pas encore branché (tâches 2.03 et 2.04). ' +
      'Utilisez « faux » dans .env.\n\n',
  );
  process.exit(1);
}

const bdd = creerBdd(config.DATABASE_URL);
const deps: Dependances = {
  config,
  bdd,
  horloge: horlogeSysteme,
  sms: creerFournisseurSms(config.SMS_FOURNISSEUR),
  email: creerFournisseurEmail(config.EMAIL_FOURNISSEUR),
  agenda: new AgendaLocal(bdd),
  geocodeur: creerGeocodeur(config.GEOCODAGE_FOURNISSEUR, config.GEOCODAGE_URL),
};

// Référentiel (métiers, catégories) toujours à jour ; entreprises de démonstration en local seulement.
if (config.NODE_ENV === 'development') await semerDemo(bdd);
else await semerReferentiel(bdd);

const app = creerApp(deps);

// Tâches périodiques (rappels, délais des missions, purges). Si pg-boss ne démarre pas,
// le serveur fonctionne quand même : seules les tâches différées sont suspendues.
let planificateur: Planificateur | undefined;
try {
  planificateur = await demarrerPlanificateur(deps, app.log);
} catch (erreur) {
  app.log.error(
    { type: erreur instanceof Error ? erreur.name : 'inconnue' },
    'planificateur non démarré : rappels et délais des missions suspendus',
  );
}

const arreter = async (): Promise<void> => {
  await planificateur?.arreter();
  await app.close();
  await bdd.$disconnect();
  process.exit(0);
};
process.once('SIGINT', () => void arreter());
process.once('SIGTERM', () => void arreter());

await app.listen({ host: config.HOTE, port: config.PORT });
