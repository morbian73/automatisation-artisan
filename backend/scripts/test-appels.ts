// Commande `pnpm test:appels` : rejoue tous les scénarios d'appels (tests/scenarios-appels/*.json)
// et affiche, pour chacun, réussite ou échec avec la raison.
// Tout se passe sur une base TEMPORAIRE et avec de faux fournisseurs : aucun appel réel,
// aucun SMS réel, aucune dépense.
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { creerBancAvecConfig } from '../src/banc/banc.ts';
import { chargerScenarios, jouerScenario } from '../src/banc/scenarios.ts';
import { creerBdd } from '../src/bdd/client.ts';
import { semerReferentiel } from '../src/bdd/seed.ts';
import { chargerConfig } from '../src/config.ts';
import { appliquerMigrations } from '../tests/preparation-globale.ts';
import { demarrerBddLocale, portLibre, RACINE_PROJET } from './bdd-locale.ts';

const filtre = process.argv.slice(2).filter((a) => a !== '--');
const scenarios = chargerScenarios(path.join(RACINE_PROJET, 'tests', 'scenarios-appels')).filter(
  (s) => filtre.length === 0 || filtre.includes(s.id),
);
if (scenarios.length === 0) {
  console.error('Aucun scénario trouvé.');
  process.exit(1);
}

console.log('Préparation de la base temporaire…');
const dossier = mkdtempSync(path.join(tmpdir(), 'secretaire-appels-'));
const acces = {
  hote: '127.0.0.1',
  port: await portLibre(),
  utilisateur: 'banc',
  motDePasse: randomBytes(12).toString('hex'),
  base: 'secretaire_banc',
};
const bddLocale = await demarrerBddLocale(acces, path.join(dossier, 'donnees'), false);
const url = `postgresql://${acces.utilisateur}:${acces.motDePasse}@${acces.hote}:${String(acces.port)}/${acces.base}`;

let echecs = 0;
try {
  await appliquerMigrations(url);
  const amorce = creerBdd(url);
  await semerReferentiel(amorce);
  await amorce.$disconnect();

  const secret = (): string => randomBytes(32).toString('hex');
  const banc = await creerBancAvecConfig(
    chargerConfig({
      NODE_ENV: 'test',
      DATABASE_URL: url,
      AGENT_TOOLS_SECRET: secret(),
      JETON_CRENEAU_SECRET: secret(),
      JETON_MISSION_SECRET: secret(),
      SESSION_SECRET: secret(),
      VOIX_WEBHOOK_SECRET: secret(),
      CHIFFREMENT_CLE: randomBytes(32).toString('base64'),
    }),
  );

  console.log(`\n${String(scenarios.length)} scénario(s) d’appel :\n`);
  for (const scenario of scenarios) {
    const resultat = await jouerScenario(banc, scenario);
    console.log(`${resultat.reussi ? '✅' : '❌'} ${resultat.id.padEnd(4)} ${resultat.titre}`);
    for (const echec of resultat.echecs) console.log(`       ↳ ${echec}`);
    if (!resultat.reussi) echecs += 1;
  }
  await banc.fermer();
} finally {
  await bddLocale.arreter();
  rmSync(dossier, { recursive: true, force: true });
}

console.log(
  echecs === 0
    ? `\nTous les scénarios réussissent (${String(scenarios.length)}/${String(scenarios.length)}).`
    : `\n${String(echecs)} scénario(s) en échec sur ${String(scenarios.length)}.`,
);
process.exit(echecs === 0 ? 0 : 1);
