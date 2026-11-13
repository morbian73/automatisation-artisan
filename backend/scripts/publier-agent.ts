// Commande `pnpm agent:publier` : crée ou met à jour l'agent vocal chez ElevenLabs à partir
// des fichiers versionnés de voice-agent/ (prompt-v0.md et outils.json).
//
//   pnpm agent:publier -- --apercu      → n'envoie RIEN : affiche ce qui serait publié
//   pnpm agent:publier                  → publie en mode « essai » (appel depuis leur site)
//   pnpm agent:publier -- --telephone   → publie en mode « téléphone » (vrai numéro, plus tard)
//
// Ce que la commande envoie à ElevenLabs : le prompt, la définition des 11 outils, l'adresse
// publique du backend (API_URL) et la valeur de AGENT_TOOLS_SECRET, rangée dans leur coffre de
// secrets pour qu'ils puissent appeler nos outils. Rien d'autre. La clé d'API n'est jamais affichée.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';

import {
  extrairePrompt,
  urlPubliqueValide,
  variablesEssai,
  versOutilElevenLabs,
  type OutilDeclare,
} from '../src/agent/elevenlabs.ts';
import { NUMERO_DEMO } from '../src/bdd/seed.ts';
import { RACINE_PROJET } from './bdd-locale.ts';

const NOM_SECRET = 'secretaire_ia_agent_tools_secret';
const NOM_AGENT = 'Secrétaire IA (développement)';
const NUMERO_CLIENT_TEST = '+33639980099'; // numéro fictif

const options = process.argv.slice(2);
const apercu = options.includes('--apercu');
const mode = options.includes('--telephone') ? 'telephone' : 'essai';

const fichierEnv = path.join(RACINE_PROJET, '.env');
if (existsSync(fichierEnv)) process.loadEnvFile(fichierEnv);

const dossier = path.join(RACINE_PROJET, 'voice-agent');
const prompt = extrairePrompt(readFileSync(path.join(dossier, 'prompt-v0.md'), 'utf8'));
const { outils } = JSON.parse(readFileSync(path.join(dossier, 'outils.json'), 'utf8')) as {
  outils: OutilDeclare[];
};
const urlBase = process.env['API_URL'] ?? '';

if (apercu) {
  const exemple = outils.map((o) =>
    versOutilElevenLabs(o, { urlBase: 'https://exemple.invalid', secretId: '(secret)', mode }),
  );
  console.log(
    `Mode : ${mode}. ${String(outils.length)} outils, prompt de ${String(prompt.length)} caractères.\n`,
  );
  console.log(JSON.stringify(exemple[1], null, 2));
  console.log('\n(Aperçu du 2ᵉ outil seulement. Rien n’a été envoyé.)');
  process.exit(0);
}

const cle = process.env['ELEVENLABS_API_KEY'] ?? '';
const secretOutils = process.env['AGENT_TOOLS_SECRET'] ?? '';
const erreurs: string[] = [];
if (cle === '')
  erreurs.push('ELEVENLABS_API_KEY est vide dans .env (clé à créer dans votre compte ElevenLabs).');
if (secretOutils === '') erreurs.push('AGENT_TOOLS_SECRET est vide : lancez « pnpm initialiser ».');
if (!urlPubliqueValide(urlBase)) {
  erreurs.push(
    'API_URL doit être l’adresse publique en https du backend (celle du tunnel, voir docs/TUNNEL_HTTPS.md). ' +
      'Une adresse « localhost » n’est pas joignable par ElevenLabs.',
  );
}
if (erreurs.length > 0) {
  console.error(`Publication impossible :\n- ${erreurs.join('\n- ')}`);
  process.exit(1);
}

const client = new ElevenLabsClient({ apiKey: cle });
const convai = client.conversationalAi;

// 1. Secret partagé : créé une seule fois dans le coffre d'ElevenLabs.
const secrets = await convai.secrets.list();
let secretId = secrets.secrets.find((s) => s.name === NOM_SECRET)?.secretId;
if (secretId === undefined) {
  secretId = (await convai.secrets.create({ name: NOM_SECRET, value: secretOutils })).secretId;
  console.log('Secret des outils enregistré chez ElevenLabs.');
} else {
  console.log(
    'Secret des outils déjà présent chez ElevenLabs (si vous avez régénéré AGENT_TOOLS_SECRET, ' +
      'mettez-le à jour dans leur interface).',
  );
}

// 2. Outils : créés ou mis à jour d'après leur nom.
const existants = await convai.tools.list();
const ids: string[] = [];
for (const outil of outils) {
  const toolConfig = versOutilElevenLabs(outil, { urlBase, secretId, mode });
  // Le format est produit par notre convertisseur (testé) ; l'API le valide à la réception.
  const requete = { toolConfig } as unknown as Parameters<typeof convai.tools.create>[0];
  const deja = existants.tools.find(
    (t) => 'name' in t.toolConfig && t.toolConfig.name === outil.nom,
  );
  const resultat =
    deja === undefined
      ? await convai.tools.create(requete)
      : await convai.tools.update(deja.id, requete);
  ids.push(resultat.id);
  console.log(`  ${deja === undefined ? 'créé      ' : 'mis à jour'}  ${outil.nom}`);
}

// 3. Agent : français, aucun message automatique (l'accueil vient de l'outil debut_appel).
const conversationConfig = {
  agent: {
    language: 'fr',
    firstMessage: '',
    ...(mode === 'essai'
      ? {
          dynamicVariables: {
            dynamicVariablePlaceholders: variablesEssai(NUMERO_DEMO, NUMERO_CLIENT_TEST),
          },
        }
      : {}),
    prompt: { prompt, toolIds: ids, timezone: 'Europe/Paris' },
  },
};
const agentId = process.env['ELEVENLABS_AGENT_ID'] ?? '';
if (agentId === '') {
  const cree = await convai.agents.create({ name: NOM_AGENT, conversationConfig });
  appendFileSync(fichierEnv, `\nELEVENLABS_AGENT_ID=${cree.agentId}\n`);
  console.log(`\nAgent créé. Son identifiant a été ajouté à .env (ELEVENLABS_AGENT_ID).`);
} else {
  await convai.agents.update(agentId, { conversationConfig });
  console.log('\nAgent mis à jour.');
}
console.log(
  `Mode « ${mode} ». Étape suivante : ouvrir l’agent dans l’interface d’ElevenLabs et lancer un appel d’essai ` +
    '(voir docs/BRANCHER_ELEVENLABS.md).',
);
