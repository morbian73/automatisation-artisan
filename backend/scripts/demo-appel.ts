// Commande `pnpm demo:appel` : simule un appel complet contre le serveur local (lancé avec
// `pnpm dev` dans un autre terminal). Aucun vrai téléphone : ce script joue le rôle de l'agent
// vocal et appelle les outils du backend, comme le fera ElevenLabs.
//
//   pnpm demo:appel               → fuite à Chambéry, rendez-vous pris chez l'artisan de démo
//   pnpm demo:appel -- message    → demande de devis, prise de message
//   pnpm demo:appel -- partenaire → adresse à Aix-les-Bains (hors zone) → mission transmise à un confrère
//   pnpm demo:appel -- gaz        → odeur de gaz : consignes de sécurité, aucun rendez-vous
//
// Ensuite : ouvrir http://localhost:4000/app (tableau de bord) et
// http://127.0.0.1:4000/dev/notifications (SMS et e-mails « envoyés » par les faux fournisseurs).
import { createHmac, randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { RACINE_PROJET } from './bdd-locale.ts';

const fichierEnv = path.join(RACINE_PROJET, '.env');
if (!existsSync(fichierEnv)) {
  console.error('Fichier .env introuvable. Lancez d’abord : pnpm initialiser');
  process.exit(1);
}
process.loadEnvFile(fichierEnv);

const base = `http://127.0.0.1:${process.env['PORT'] ?? '4000'}`;
const secretOutils = process.env['AGENT_TOOLS_SECRET'] ?? '';
const secretWebhook = process.env['VOIX_WEBHOOK_SECRET'] ?? '';
const NUMERO_ASSISTANT = '+33465710001'; // Plomberie Démo Chambéry
const appelant = `+3363998${String(randomInt(1000, 9999))}`; // numéro fictif
const callId = `demo-${String(Date.now())}`;
const scenario = process.argv.slice(2).find((a) => a !== '--') ?? 'rdv';

interface Reponse {
  etat: string;
  message_agent: string;
  donnees: Record<string, unknown>;
}

let numero = 0;
async function outil(nom: string, args: Record<string, unknown> = {}): Promise<Reponse> {
  numero += 1;
  const reponse = await fetch(`${base}/agent/tools/${nom}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-agent-secret': secretOutils },
    body: JSON.stringify({
      call_id: callId,
      tool_call_id: `demo-${String(numero)}`,
      numero_appele: NUMERO_ASSISTANT,
      numero_appelant: appelant,
      arguments: args,
    }),
  });
  if (!reponse.ok) throw new Error(`${nom} : HTTP ${String(reponse.status)}`);
  const r = (await reponse.json()) as Reponse;
  console.log(`\n🔧 ${nom}  →  état « ${r.etat} »`);
  console.log(`   🤖 ${r.message_agent}`);
  return r;
}

function client(phrase: string): void {
  console.log(`\n🧑 ${phrase}`);
}

async function finAppel(transcription: string): Promise<void> {
  const corps = JSON.stringify({
    type: 'fin_appel',
    call_id: callId,
    transcription,
    raison_fin: 'termine_agent',
  });
  const signature = `sha256=${createHmac('sha256', secretWebhook).update(corps).digest('hex')}`;
  const reponse = await fetch(`${base}/webhooks/voix/faux`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-webhook-signature': signature },
    body: corps,
  });
  const r = (await reponse.json()) as { issue?: string };
  console.log(`\n📞 Fin de l’appel  →  issue « ${r.issue ?? 'inconnue'} »`);
}

try {
  await fetch(`${base}/sante`);
} catch {
  console.error(
    `Le serveur ne répond pas sur ${base}. Lancez « pnpm dev » dans un autre terminal.`,
  );
  process.exit(1);
}

console.log(`Appel simulé « ${scenario} » depuis le ${appelant} (numéro fictif)`);
await outil('debut_appel');

if (scenario === 'gaz') {
  client('Ça sent le gaz dans ma cuisine !');
  await outil('qualifier_demande', { description: 'Ça sent le gaz dans ma cuisine' });
  await finAppel('client : ça sent le gaz dans ma cuisine');
} else if (scenario === 'message') {
  client('Je voudrais un devis pour refaire ma salle de bain.');
  await outil('qualifier_demande', {
    description: 'Je voudrais un devis pour refaire ma salle de bain',
  });
  await outil('prendre_message', {
    client: { nom: 'M. Démo' },
    commune: 'Chambéry',
    message: 'Devis pour une salle de bain complète, à rappeler en fin de journée',
  });
  await finAppel('client : je voudrais un devis pour ma salle de bain');
} else {
  client('Bonjour, j’ai une fuite sous l’évier de la cuisine.');
  await outil('qualifier_demande', { description: 'J’ai une fuite sous l’évier de la cuisine' });
  const adresse =
    scenario === 'partenaire'
      ? '15 rue de Genève, 73100 Aix-les-Bains'
      : '8 avenue de Lyon, 73000 Chambéry';
  client(`J’habite au ${adresse}.`);
  const zone = await outil('verifier_zone', { adresse_texte: adresse });

  if (zone.etat === 'hors_zone') {
    client('Oui, d’accord pour un confrère.');
    const mission = await outil('chercher_partenaire', {
      consentement_transmission: true,
      client: { nom: 'Mme Démo' },
    });
    if (mission.etat === 'recherche_lancee') {
      console.log(
        '\n➡️  Un SMS de proposition est « envoyé » au partenaire. Ouvrez /dev/notifications, ' +
          'copiez le lien qui finit le SMS (…/m/…) dans votre navigateur et cliquez sur « Accepter ».\n' +
          '    Attention : entre 21 h et 7 h, une mission non urgente attend 7 h avant de partir ' +
          '(plage de silence) : le SMS n’apparaîtra qu’à ce moment-là.',
      );
    }
    await finAppel('client : fuite sous l’évier, d’accord pour un confrère');
  } else {
    const dispo = await outil('verifier_disponibilite');
    const creneaux = (dispo.donnees['creneaux'] ?? []) as { jeton: string; libelle_oral: string }[];
    const choisi = creneaux[0];
    if (choisi === undefined) {
      await outil('prendre_message', { client: { nom: 'M. Démo' }, message: 'Fuite sous l’évier' });
    } else {
      client(`Le premier créneau me va : ${choisi.libelle_oral}. Je suis M. Démo.`);
      await outil('reserver_creneau', { jeton_creneau: choisi.jeton, client: { nom: 'M. Démo' } });
    }
    await finAppel('client : fuite sous l’évier de la cuisine');
  }
}

console.log(
  `\nÀ voir maintenant :\n  • tableau de bord : http://localhost:4000/app\n  • SMS et e-mails : ${base}/dev/notifications\n`,
);
