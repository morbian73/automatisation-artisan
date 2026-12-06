# Exposer le backend local en HTTPS (tunnel) — tâche 1.04

> Statut : **procédure rédigée, pas encore testée** (elle demande d'installer un programme sur ton poste : voir [JOURNAL_AUTONOME.md](JOURNAL_AUTONOME.md) §4).

## À quoi ça sert ?
L'agent vocal (ElevenLabs) tourne sur Internet. Pour appeler les outils de ton backend, il a besoin d'une adresse **publique en HTTPS**. Tant que le backend tourne sur ton ordinateur (`http://127.0.0.1:4000`), il est invisible de l'extérieur. Un **tunnel** crée une adresse publique temporaire qui renvoie vers ton poste.

Tu n'en as besoin **que pour tester avec le vrai agent vocal**. Les tests automatiques et le banc d'appels simulés (`pnpm test:appels`) fonctionnent sans tunnel.

## Outil proposé : Cloudflare Tunnel (`cloudflared`), mode « quick tunnel »
- Gratuit, **sans compte**, sans carte bancaire.
- L'adresse change à chaque lancement (suffisant pour le développement).

### Étapes
1. Installer `cloudflared` (une seule fois). Dans PowerShell :
   ```powershell
   winget install --id Cloudflare.cloudflared
   ```
   Ferme puis rouvre le terminal.
2. Dans un premier terminal, à la racine du projet, démarrer le backend :
   ```bash
   pnpm dev
   ```
   Attends la ligne `Server listening at http://127.0.0.1:4000`.
3. Dans un second terminal, à la racine du projet, démarrer le relais vocal :
   ```powershell
   node scripts/relais-voix.mjs
   ```
   Dans un troisième terminal, ouvrir le tunnel vers le relais :
   ```bash
   cloudflared tunnel --protocol http2 --url http://127.0.0.1:4001
   ```
   Le programme affiche une adresse du type `https://quelques-mots-au-hasard.trycloudflare.com`.
4. Vérifier depuis l'extérieur (par exemple avec le navigateur de ton téléphone, **en 4G**, pas en Wi-Fi) :
   `https://…trycloudflare.com/sante` doit afficher `{"statut":"ok", …}`.
5. Copier cette adresse dans `.env` (`API_URL=…`) et dans la configuration des outils de l'agent vocal ([voice-agent/](../voice-agent/README.md)).
6. Pour arrêter : `Ctrl + C` dans chaque terminal.

## Sécurité
- Le tunnel rend les routes vocales et `/sante` **accessibles à Internet** tant qu’il est ouvert. Le relais bloque notamment `/app` et `/dev/notifications`. Ferme le tunnel après l’essai.
- Les outils de l'agent refusent toute requête sans le secret `AGENT_TOOLS_SECRET` (en-tête `X-Agent-Secret`). Ne publie jamais ce secret.
- Les routes « bac à sable » (`/dev/*`) sont désactivées dès que `NODE_ENV` vaut `production`.
- N'utilise pas le tunnel avec des données de vrais clients : c'est un outil de développement. En pilote, le backend sera hébergé (tâche 5.04).

## Alternative
`ngrok` fait la même chose mais demande de créer un compte.
