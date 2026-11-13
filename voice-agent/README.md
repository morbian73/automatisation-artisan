# voice-agent/

Configuration **versionnée** de l'agent vocal hébergé chez le fournisseur choisi ([ADR 0002](../docs/decisions/0002-fournisseur-vocal.md)).
On **ne développe pas de moteur vocal** : ce dossier ne contient que des prompts et de la configuration.
L'agent ne décide de rien : il appelle les outils du backend ([FLUX_APPEL.md](../docs/FLUX_APPEL.md)).

| Fichier | Contenu |
|---|---|
| [prompt-v0.md](prompt-v0.md) | Prompt système (comment parler, quand appeler un outil). Aucune règle métier. |
| [outils.json](outils.json) | Les 11 outils à déclarer chez le fournisseur, avec leurs arguments. |

## État (2026-11-12)
- Rédigé sans compte fournisseur : **jamais testé avec une vraie voix**.
- Le backend, lui, est testé : `pnpm test:appels` rejoue 26 scénarios d'appel avec un agent « scripté ».
- Un test garantit que chaque outil de `outils.json` existe bien dans le backend, et inversement.

## Publication
`pnpm agent:publier` envoie le prompt et les outils à ElevenLabs (`-- --apercu` pour voir sans envoyer). Guide complet : [docs/BRANCHER_ELEVENLABS.md](../docs/BRANCHER_ELEVENLABS.md). Les étapes manuelles ci-dessous restent valables si l'on préfère tout saisir dans leur interface.

## Pour brancher le vrai agent (à faire avec le fondateur, tâche 1.05)
1. Créer le compte ElevenLabs (et Retell pour la comparaison 1.05b).
2. Créer un agent, coller `prompt-v0.md`, choisir une voix française.
3. Déclarer chaque outil de `outils.json` comme « webhook tool » :
   - URL : `https://<adresse du tunnel ou du serveur>/agent/tools/<nom>` ;
   - en-tête `X-Agent-Secret` : la valeur de `AGENT_TOOLS_SECRET` (dans le coffre de secrets du fournisseur) ;
   - corps : `call_id`, `numero_appele`, `numero_appelant` remplis par les **variables système** du fournisseur ; `arguments` rempli par le LLM.
4. Régler le webhook de fin d'appel vers `/webhooks/voix/elevenlabs` : l'adaptateur est écrit (secret `ELEVENLABS_WEBHOOK_SECRET` dans `.env`),
   à confirmer au premier vrai appel.
5. Désactiver la conservation de l'audio et des transcriptions chez le fournisseur ([ADR 0010](../docs/decisions/0010-conservation-audio.md)).
6. Exporter la configuration obtenue dans ce dossier.
