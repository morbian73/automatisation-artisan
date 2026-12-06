# Brancher le vrai agent vocal ElevenLabs — tâche 1.05

> Statut (13 novembre 2026) : **le code est prêt et testé contre le format documenté, mais rien n'a encore été essayé avec un vrai compte.** Attendez-vous à quelques ajustements au premier essai : c'est normal, et c'est l'objet de l'étape 6.
> Budget : le plan gratuit d'ElevenLabs annonce 15 minutes de conversation par mois, sans carte bancaire. À revérifier sur leur page de tarifs au moment de créer le compte.

## Ce que vous allez obtenir
Un assistant qui parle français dans votre navigateur (appel d'essai depuis le site d'ElevenLabs, sans numéro de téléphone) et qui appelle **votre** backend pour qualifier la demande, proposer des créneaux et prendre un rendez-vous. Le vrai numéro de téléphone viendra après (tâche 1.10, Twilio).

## Qui fait quoi
| Étape | Qui |
|---|---|
| 1. Installer le tunnel | Vous |
| 2. Créer le compte et la clé d'API | Vous |
| 3. Ranger la clé dans `.env` | Vous |
| 4. Démarrer le backend, le relais et le tunnel | Vous (3 terminaux) |
| 5. Publier l'agent | Une commande |
| 6. Premier appel d'essai et réglages | Ensemble |
| 7. Fin d'appel (webhook) | Ensemble |

## 1. Installer le tunnel (une seule fois)
ElevenLabs tourne sur Internet et doit pouvoir joindre votre backend, qui tourne sur votre ordinateur. Suivez [TUNNEL_HTTPS.md](TUNNEL_HTTPS.md), étape 1.

## 2. Créer le compte ElevenLabs et une clé d'API
1. Créez le compte sur le site d'ElevenLabs (c'est à vous de le faire : votre e-mail, votre mot de passe).
2. Dans les réglages du compte, créez une **clé d'API**. Si l'interface propose de limiter les droits de la clé, ne cochez que ce qui concerne les agents (« ElevenLabs Agents » / « Conversational AI »), en écriture.
3. Copiez la clé : elle n'est affichée qu'une fois.

## 3. Ranger la clé dans `.env`
Ouvrez le fichier `.env` à la racine du projet (créé par `pnpm initialiser`) et ajoutez une ligne :
```
ELEVENLABS_API_KEY=collez_la_clé_ici
```
**Ne collez jamais cette clé dans une conversation, un e-mail ou un fichier versionné.** Le fichier `.env` est ignoré par git.

## 4. Démarrer le backend et le tunnel
Terminal 1 :
```bash
pnpm dev
```
Terminal 2, à la racine du projet, une fois le serveur démarré :

```powershell
node scripts/relais-voix.mjs
```

Le relais écoute sur le port 4001. Il transmet uniquement `GET /sante`, les outils de l’agent et le webhook ElevenLabs. Le tableau de bord et les notifications de développement restent accessibles sur le port local 4000.

Terminal 3 :
```bash
cloudflared tunnel --protocol http2 --url http://127.0.0.1:4001
```
Le tunnel affiche une adresse du type `https://quelques-mots.trycloudflare.com`. Dans `.env`, remplacez la ligne `API_URL=…` par cette adresse :
```
API_URL=https://quelques-mots.trycloudflare.com
```

Avant de publier, vérifiez l’adresse publique dans votre navigateur. Avec `/sante`, vous devez voir `"statut":"ok"`. Avec `/dev/notifications`, vous devez obtenir une page 404. Si les notifications s’affichent, arrêtez le tunnel et relancez-le vers le port 4001. Pour consulter les notifications pendant l’essai, gardez l’adresse locale `http://127.0.0.1:4000/dev/notifications`.
⚠️ Cette adresse **change à chaque lancement du tunnel**. À chaque nouvelle session : mettre à jour `API_URL`, relancer `pnpm dev`, puis republier l'agent (étape 5).

## 5. Publier l'agent
D'abord, voir ce qui serait envoyé, sans rien envoyer :
```bash
pnpm agent:publier -- --apercu
```
Puis publier :
```bash
pnpm agent:publier
```
La commande :
- enregistre `AGENT_TOOLS_SECRET` dans le coffre de secrets d'ElevenLabs (c'est ce qui les autorise à appeler vos outils) ;
- crée ou met à jour les 11 outils de [voice-agent/outils.json](../voice-agent/outils.json) ;
- crée l'agent avec le prompt de [voice-agent/prompt-v0.md](../voice-agent/prompt-v0.md), en français, et note son identifiant dans `.env`.

Elle est en mode **« essai »** : comme un appel depuis leur site n'a pas de numéro de téléphone, l'agent se présente comme l'entreprise de démonstration (« Plomberie Démo Chambéry ») et le client porte un numéro fictif.

Si la commande échoue avec un message d'ElevenLabs, copiez-moi ce message (il ne contient pas votre clé) : le format de leur API peut différer légèrement de ce que j'ai lu dans leur bibliothèque.

## 6. Premier appel d'essai
1. Dans l'interface d'ElevenLabs, ouvrez l'agent « Secrétaire IA (développement) ».
2. Choisissez une **voix française** et, dans les réglages de confidentialité, la durée de conservation la plus courte possible pour l'audio et les transcriptions (voir [ADR 0010](decisions/0010-conservation-audio.md)).
3. Lancez l'appel d'essai (« Test AI agent ») et autorisez le micro.
4. Dites par exemple : « Bonjour, j'ai une fuite sous l'évier », puis donnez l'adresse « 8 avenue de Lyon à Chambéry ».

Ce que vous devez constater :
- l'assistant commence par l'accueil de Plomberie Démo Chambéry, avec « assistant virtuel » et « appel transcrit » ;
- il propose des créneaux datés (jamais « demain » tout seul) ;
- il ne dit « c'est noté » qu'après la réservation ;
- le rendez-vous apparaît dans le tableau de bord (<http://localhost:4000/app>) et le faux SMS dans <http://127.0.0.1:4000/dev/notifications>.

Notez ce qui ne va pas (hésitations, mauvais outil, phrase bizarre) : on corrige le prompt, on relance `pnpm agent:publier`, on réessaie.

## 7. Fin d'appel (webhook)
Pour que le résumé de l'appel et le SMS à l'artisan partent à la fin :
1. Dans les réglages des agents chez ElevenLabs, créez un **webhook de fin d'appel** (« post-call webhook ») vers `https://…trycloudflare.com/webhooks/voix/elevenlabs`, événement « transcription ».
2. ElevenLabs affiche un **secret** : ajoutez-le dans `.env` puis relancez `pnpm dev`.
```
ELEVENLABS_WEBHOOK_SECRET=collez_le_secret_ici
```
Sans ce secret, la route répond 503 et refuse tout : c'est voulu.

## Ce qui reste à vérifier avec le vrai compte
- Le format exact accepté par leur API pour les outils (listes, objets imbriqués).
- La présence des numéros de téléphone dans le message de fin d'appel (annoncée dans leur documentation, non montrée).
- La possibilité de supprimer immédiatement audio et transcriptions (« zero retention ») sur votre formule.
- Le délai de réponse réel des outils à travers le tunnel (objectif : moins de 1,5 s).
- Le passage en mode téléphone (`pnpm agent:publier -- --telephone`) et le transfert d'appel : avec Twilio, tâche 1.10.
