# CLAUDE.md — mémoire du projet

## Le projet en 5 lignes
SaaS B2B « secrétaire téléphonique IA » pour artisans (pilote : plomberie et chauffage à Aix-les-Bains, Chambéry et Annecy).
Un agent vocal hébergé répond aux appels en français, qualifie la demande et appelle les **outils du backend**.
Le backend consulte Google Agenda, réserve le RDV et notifie l'artisan et le client par SMS.
Si l'artisan est complet, le backend sollicite un **artisan partenaire** du réseau et suit la commission d'apport d'affaires.
Le fondateur est **débutant** : explique chaque commande, privilégie les solutions simples.

## Docs clés
- Besoin : [docs/CAHIER_DES_CHARGES.md](docs/CAHIER_DES_CHARGES.md) (source de vérité fonctionnelle), [docs/PRD.md](docs/PRD.md)
- Technique : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/API.md](docs/API.md), [docs/MODELE_DONNEES.md](docs/MODELE_DONNEES.md)
- Métier : [docs/FLUX_APPEL.md](docs/FLUX_APPEL.md), [docs/MOTEUR_DISPATCH.md](docs/MOTEUR_DISPATCH.md)
- Plan : [docs/ROADMAP.md](docs/ROADMAP.md) · Tests : [docs/TESTS.md](docs/TESTS.md)
- Décisions : [docs/decisions/](docs/decisions/README.md) · Juridique : [docs/RGPD_ET_JURIDIQUE.md](docs/RGPD_ET_JURIDIQUE.md)
- Briques et fournisseurs : [docs/BRIQUES_OPEN_SOURCE.md](docs/BRIQUES_OPEN_SOURCE.md), [docs/COMPARATIF_FOURNISSEURS.md](docs/COMPARATIF_FOURNISSEURS.md)

## Stack (validée le 2026-11-06, voir les ADR)
- Monorepo **pnpm** : `backend/` (Fastify), `frontend/` (Next.js), `shared/` (types + schémas Zod), `voice-agent/` (prompts + config).
- **TypeScript 6.0 strict**, Node.js 24 LTS, pnpm 12, PostgreSQL 16 + Prisma, pg-boss, Luxon, Better Auth, Vitest 5 (versions exactes : `package.json`, amendement de l'ADR 0001).
- Agent vocal : ElevenLabs Agents (plan B : Retell). Téléphonie et SMS : voir ADR 0003. Agenda : Google Calendar API.
- Hébergement : PaaS en UE (Clever Cloud proposé). Liste fermée des dépendances : ADR 0012.

## Commandes
À lancer depuis la racine du projet.
```bash
pnpm install          # installer / mettre à jour les dépendances (après chaque changement de package.json)
pnpm test             # lancer tous les tests une fois (Vitest)
pnpm test:watch       # relancer les tests automatiquement à chaque modification
pnpm lint             # vérifier le code (ESLint)
pnpm format           # mettre en forme le code (Prettier)
pnpm format:check     # vérifier la mise en forme sans rien modifier
pnpm typecheck        # vérifier les types TypeScript
pnpm initialiser      # créer le fichier .env local avec des secrets aléatoires (une seule fois)
pnpm dev              # démarrer la base locale + le backend (http://127.0.0.1:4000/sante) ; arrêt : Ctrl + C
pnpm db:migrate       # créer / mettre à jour les tables (démarre la base locale embarquée si besoin)
pnpm db:generer       # régénérer le client Prisma (fait automatiquement par pnpm install)
pnpm demo:partenaire  # ouvrir ensuite http://127.0.0.1:4012/atelier (base jetable, messages fictifs)
pnpm test:appels      # rejouer les 27 scénarios d'appels simulés (base temporaire, faux fournisseurs)
pnpm demo:appel       # simuler un appel contre le serveur lancé par pnpm dev (variantes : -- message | partenaire | gaz)
pnpm agent:publier    # créer / mettre à jour l'agent ElevenLabs (-- --apercu pour ne rien envoyer) : docs/BRANCHER_ELEVENLABS.md
pnpm verifier         # tout d'un coup : types + lint + mise en forme + tests (avant chaque commit)
```
Tableau de bord provisoire : http://localhost:4000/app · faux SMS et e-mails : http://127.0.0.1:4000/dev/notifications.
Base locale : PostgreSQL **embarqué** (ADR 0013), dossier `.bdd-locale/`, aucun Docker requis. Les tests utilisent une base temporaire.
Tests : fichiers `*.test.ts` à côté du code, dans `backend/src`, `shared/src`, `frontend/src`.

## Règles non négociables
1. **Le backend est le seul centre de décision.** L'agent vocal n'appelle que des outils (`/agent/tools/*`). Il ne calcule jamais un créneau, ne confirme jamais rien sans `etat = "confirme"` / `"acceptee"` renvoyé par le backend, ne choisit jamais un partenaire, un prix ou une commission. Aucune règle métier dans les prompts.
2. **Jamais de RDV confirmé sans validation réelle** : revérification de l'agenda + verrou + contrainte `EXCLUDE` en base ; pour un partenaire, son **acceptation explicite** en plus.
3. **Aucun secret dans le code ni dans git.** Tout passe par les variables d'environnement ; `.env.example` ne contient que des noms. Jetons OAuth chiffrés en base. Pas de données personnelles en clair dans les logs.
4. **Aucun code de LunarAI-Plumbing** (privé), ni de ses dépôts renommés.
5. **Respect des licences** : on ne copie du code que s'il est sous MIT, Apache-2.0 ou BSD, avec sa notice (dans `THIRD_PARTY_NOTICES.md`). AGPL/GPL/LGPL (DeskRoute, Easy!Appointments, OCA…) = inspiration seulement. Ne pas ouvrir `research/DeskRoute` pendant l'écriture du module équivalent.
6. `research/` sert à l'audit uniquement : jamais importé, jamais versionné, jamais exécuté.
7. **Ne rien développer de la liste « hors périmètre »** ([PRD.md](docs/PRD.md) §6) : marketplace ouverte, comptabilité, CRM complexe, app mobile native, optimisation de tournées, IA entraînée, paiement ou redistribution automatique des commissions.
8. **RGPD** : annonce « assistant virtuel » dès l'accueil ; minimisation (le partenaire ne voit l'adresse et le téléphone qu'après acceptation) ; purges automatiques ([RGPD_ET_JURIDIQUE.md](docs/RGPD_ET_JURIDIQUE.md)).
9. Multi-entreprise : toute requête est filtrée par `entreprise_id` ; l'entreprise est déduite du numéro appelé ou de la session, jamais d'un paramètre fourni par le LLM.
10. Nouvelle dépendance hors de la liste de l'ADR 0012 : justification obligatoire (licence, activité, nécessité).

## Conventions de code
- TypeScript `strict`, pas de `any` (sinon commentaire justifié). ESLint + Prettier, à lancer avant chaque commit.
- Identifiants de code en anglais (`checkAvailability`). Noms de tables, colonnes, outils de l'agent et textes d'interface en français (voir [MODELE_DONNEES.md](docs/MODELE_DONNEES.md), [API.md](docs/API.md)).
- Logique métier en **fonctions pures** testables (créneaux, filtrage, score, commission) ; les E/S (Google, SMS, BDD) sont isolées dans des modules dédiés.
- Toute entrée externe (agent, webhook, formulaire) est validée par un schéma **Zod**.
- Dates en `timestamptz` (stockage UTC), calculs en `Europe/Paris` avec Luxon. Jamais `new Date()` sans fuseau explicite dans la logique métier.
- Outils de l'agent : toujours HTTP 200 avec un `etat` explicite, idempotents via `tool_call_id`, réponse en < 1,5 s.

## Conventions de commit
- **Conventional Commits en français** : `feat(dispatch): passage au partenaire suivant après expiration`, `fix(calendrier): …`, `docs: …`, `test: …`, `chore: …`.
- Un commit = un changement cohérent ; on référence l'ID de la tâche de la ROADMAP (`[2.05]`).
- Jamais de commit sur `main` sans que tests et lint passent. Branches : `tache/2.05-verifier-disponibilite`.

## Méthode de travail
1. **Une tâche de la ROADMAP à la fois**, dans l'ordre. On la coche quand elle est terminée.
2. **Plan avant code** : présenter le plan (fichiers touchés, approche, tests prévus) et attendre la validation du fondateur.
3. **Tests avant de déclarer « terminé »** : le critère « terminé » de la tâche est vérifié et les tests passent. Montrer la sortie des tests.
4. **Doc à jour** : si une décision change, on met à jour le document concerné et on écrit un nouvel ADR (on ne réécrit pas un ADR accepté).
5. Expliquer simplement ce qui a été fait et comment le vérifier soi-même (commande à lancer, ce qu'on doit voir).
6. En cas de doute sur le métier ou le juridique : demander, ne pas supposer.

## État actuel
Dernière recette locale et prérequis du pilote : [RECETTE_LOCALE.md](docs/RECETTE_LOCALE.md).
**Mode autonome du 10 au 13 novembre 2026** : phases 1 à 3 écrites et testées (outils de l'agent, agenda, réservation, réseau de partenaires, commissions), connexion + API + tableau de bord provisoire, purges RGPD. `pnpm verifier` (201 tests) et `pnpm test:appels` (26 scénarios) au vert, tout est dans `main`.
**Tout tourne avec de FAUX fournisseurs** (voix, téléphonie, SMS, e-mail, Google Agenda) : rien n'a été testé en conditions réelles. Décisions prises seul, tâches partielles et actions attendues du fondateur : [docs/JOURNAL_AUTONOME.md](docs/JOURNAL_AUTONOME.md), ADR 0013 et 0014 (statut « Proposé »).
**Branchement ElevenLabs (1.05), partie « sans compte » faite le 2026-11-13** : `tool_call_id` facultatif, webhook `/webhooks/voix/elevenlabs` (signature vérifiée), `pnpm agent:publier`. Écrit d'après la documentation et la bibliothèque officielle, **jamais essayé avec un vrai compte**.
**Prochaine étape** : le fondateur suit [docs/BRANCHER_ELEVENLABS.md](docs/BRANCHER_ELEVENLABS.md) (tunnel, compte, clé dans `.env`), puis premier appel d'essai ensemble.
Plan du code backend : `agent/` (outils), `appels/` (fin d'appel), `calendrier/`, `dispatch/`, `notifications/`, `comptes/` (connexion), `tableau/` (API + page), `taches/` (échéances, purges), `fournisseurs/` et `geocodage/` (interfaces + faux), `banc/` (scénarios).
Note : sur ce poste, `pnpm verifier` peut prendre plusieurs minutes quand le processeur est saturé par d'autres programmes.
