// Atelier autonome et jetable. Ne lit ni .env ni la base de développement.
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { creerBancAvecConfig, idAppel, type Banc } from '../src/banc/banc.ts';
import { semerReferentiel } from '../src/bdd/seed.ts';
import { chargerConfig } from '../src/config.ts';
import { appliquerMigrations } from '../tests/preparation-globale.ts';
import { demarrerBddLocale, portLibre } from './bdd-locale.ts';

const port = 4012;
const host = '127.0.0.1';
const origin = 'http://127.0.0.1:4012';
const folder = mkdtempSync(path.join(tmpdir(), 'atelier-partenaire-'));
const password = randomBytes(16).toString('hex');
const dbPort = await portLibre();
const local = await demarrerBddLocale(
  { hote: host, port: dbPort, utilisateur: 'atelier', motDePasse: password, base: 'atelier' },
  path.join(folder, 'bdd'),
  false,
);
const url = 'postgresql://atelier:' + password + '@' + host + ':' + String(dbPort) + '/atelier';
const secret = () => randomBytes(32).toString('hex');
let bench: Banc | undefined;
try {
  await appliquerMigrations(url);
  bench = await creerBancAvecConfig(
    chargerConfig({
      NODE_ENV: 'test',
      DATABASE_URL: url,
      API_URL: origin,
      APP_URL: origin,
      AGENT_TOOLS_SECRET: secret(),
      JETON_CRENEAU_SECRET: secret(),
      JETON_MISSION_SECRET: secret(),
      SESSION_SECRET: secret(),
      VOIX_WEBHOOK_SECRET: secret(),
      CHIFFREMENT_CLE: randomBytes(32).toString('base64'),
    }),
  );
  await workshop(bench);
} finally {
  await bench?.fermer();
  await local.arreter();
  rmdirSync(folder);
}

async function workshop(b: Banc) {
  await semerReferentiel(b.bdd);
  const email = 'julien@demo.invalid';
  const julien = await b.entreprise({ email, raison_sociale: 'Julien Plomberie' });
  await b.bdd.indisponibilite.create({
    data: {
      artisan_id: julien.artisan_id,
      debut: b.temps.horloge().startOf('day').toJSDate(),
      fin: b.temps.horloge().plus({ days: 30 }).toJSDate(),
    },
  });
  const app = b.app;
  // Ces commandes n'existent que dans le processus isolé de l'atelier.
  app.addHook('onRequest', async (req, reply) => {
    if (
      (req.headers.host !== new URL(origin).host &&
        !req.url.startsWith('/agent/tools/') &&
        req.url !== '/webhooks/voix/faux') ||
      (req.headers.origin && req.headers.origin !== origin)
    ) {
      return reply.code(403).send({ etat: 'origine_refusee' });
    }
  });
  app.addHook('onSend', async (req, reply, payload) => {
    if (
      typeof payload === 'string' &&
      req.url !== '/atelier' &&
      String(reply.getHeader('content-type')).startsWith('text/html')
    ) {
      return payload.replace(
        /<main[^>]*>/,
        '<p><a href="/atelier">Retour à l’atelier partenaire</a></p>$&',
      );
    }
    return payload;
  });
  let stop: () => void;
  const finished = new Promise<void>((resolve) => {
    stop = resolve;
  });
  app.post('/atelier/fermer', async (req, reply) => {
    if (req.headers.origin !== origin) return reply.code(403).send();
    reply.raw.once('finish', () => stop());
    return reply
      .type('text/plain; charset=utf-8')
      .send('Atelier fermé. Vous pouvez fermer cet onglet.');
  });
  let status = '';
  app.post('/atelier/julien', async (_req, reply) => {
    const previous = b.deps.email.envoyes.length;
    await app.inject({
      method: 'POST',
      url: '/auth/lien-magique',
      headers: { host: new URL(origin).host },
      payload: { email },
    });
    const link = b.deps.email.envoyes
      .slice(previous)
      .find((m) => m.destinataire === email)
      ?.texte.match(/\/auth\/callback\?jeton=[\w-]+/)?.[0];
    if (!link)
      return reply.code(429).send('Limite de connexions atteinte. Redémarrez cet atelier.');
    return reply.redirect(link, 303);
  });
  app.post('/atelier/appel', async (_req, reply) => {
    if (!status || status.startsWith('Vérifiez')) {
      status = 'Recherche en cours';
      const result = await simulate(b, {
        call_id: idAppel(),
        numero: julien.numero,
        appelant: '+33639980098',
      });
      status =
        result === 'recherche_lancee'
          ? 'Mission proposée. Ouvrez le SMS ci-dessous.'
          : 'Vérifiez le partenariat, la zone, les horaires et les prestations.';
    }
    return reply.redirect('/atelier', 303);
  });
  app.get('/atelier', (_req, reply) => {
    const code = b.deps.email.envoyes.at(-1)?.texte.match(/Code de vérification : (\d{6})/)?.[1];
    const messages = b.deps.sms.envoyes
      .slice()
      .reverse()
      .map((m) => {
        const link = m.texte.match(/(\/app#invitation=[\w-]+|\/m\/[\w.-]+)$/)?.[1];
        const text = m.texte
          .replace(/https?:\/\/\S+$/, '')
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;');
        return (
          '<article><strong>SMS pour ' +
          m.destinataire +
          '</strong><p>' +
          text +
          '</p>' +
          (link
            ? '<a target="_blank" rel="noreferrer" href="' +
              link +
              '">Ouvrir ' +
              (link.startsWith('/m/') ? 'la mission' : 'l’invitation') +
              '</a>'
            : '') +
          '</article>'
        );
      });
    return reply
      .header('cache-control', 'no-store')
      .header('referrer-policy', 'same-origin')
      .header(
        'content-security-policy',
        "default-src 'none'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      )
      .type('text/html; charset=utf-8').send(`<!doctype html>
<html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Atelier partenaire</title><link rel="stylesheet" href="/app/style.css">
<header>Secrétaire IA · Exercice local</header><main><h1>De l’invitation à la commission</h1>
<p>Gardez cet onglet ouvert. Les autres onglets partagent le même compte. Utilisez uniquement des données fictives. L’horloge est fixée au jeudi 12 novembre à 9 h.</p>
<section class="carte"><h2>1. Inviter un artisan</h2><p>Dans Partenaires, invitez le 06 39 98 00 64 à 12 %. Revenez ici et actualisez les messages.</p>
<form action="/atelier/julien" method="post"><button class="action">Ouvrir le compte de Julien</button></form></section>
<section class="carte"><h2>2. Lire les messages fictifs</h2>
<p>Ouvrez l’invitation. Choisissez Fuite d’eau, Chambéry et les horaires proposés. Utilisez camille@demo.invalid et demandez le code. Actualisez à nouveau cette page.</p>
<p><a href="/atelier">Actualiser les messages</a></p>
${code ? '<p><strong>Code fictif · ' + code + '</strong></p>' : ''}
${messages.join('<hr>') || '<p>Aucun SMS pour le moment.</p>'}</section>
<section class="carte"><h2>3. Tester la première mission</h2>
<p>Une fois le partenariat actif, simulez une fuite chez un client de Julien. Acceptez la proposition dans les messages ci-dessus.</p>
${status ? '<p role="status">' + status + '</p>' : ''}
${!status || status.startsWith('Vérifiez') ? '<form action="/atelier/appel" method="post"><button class="action">Simuler l’appel</button></form>' : ''}
</section><section class="carte"><h2>4. Vérifier la commission</h2>
<p>Dans le tableau du partenaire, ouvrez Rendez-vous, déclarez l’intervention réalisée à 200 € HT et cochez le règlement du client. Vérifiez les 24 € dans Commissions. Rouvrez ensuite le compte de Julien pour voir la somme à recevoir.</p>
<a target="_blank" rel="noreferrer" href="/app">Ouvrir le tableau actuel</a></section>
<form action="/atelier/fermer" method="post"><button class="action secondaire">Fermer et effacer cet exercice</button></form></main></html>`);
  });
  await app.listen({ host, port });
  console.log(
    'Atelier fictif disponible sur ' +
      origin +
      '/atelier · Ctrl+C pour fermer et effacer la base temporaire.',
  );
  process.once('SIGINT', () => stop());
  process.once('SIGTERM', () => stop());
  await finished;
}

async function simulate(b: Banc, call: { call_id: string; numero: string; appelant: string }) {
  await b.outil('qualifier_demande', call, { description: 'Fuite sous l’évier' });
  await b.outil('verifier_zone', call, { adresse_texte: '12 rue de la Paix, 73000 Chambéry' });
  await b.outil('verifier_disponibilite', call);
  const result = await b.outil('chercher_partenaire', call, {
    consentement_transmission: true,
    client: { nom: 'Mme Démo' },
  });
  await b.finAppel({ call_id: call.call_id });
  return result.etat;
}
