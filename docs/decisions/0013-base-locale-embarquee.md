# ADR 0013 — Base PostgreSQL embarquée pour le développement et les tests

- **Statut** : Proposé (décision prise en mode autonome le 2026-11-10, à relire par le fondateur)
- **Date** : 2026-11-10
- **Complète** : [ADR 0001](0001-langage-backend.md) et [ADR 0012](0012-briques-open-source.md) (nouvelle dépendance hors liste)

## Contexte
La tâche 1.02 prévoyait un PostgreSQL local lancé avec Docker (`docker-compose`). Docker n'est pas installé sur le poste du fondateur, et l'installer demande son intervention (droits administrateur, redémarrage, WSL 2). Le mode autonome interdit de bloquer là-dessus. Il faut pourtant un **vrai** PostgreSQL : la contrainte `EXCLUDE` anti double réservation, `btree_gist`, les verrous et pg-boss n'existent pas dans SQLite ni dans les émulateurs.

## Options
1. Attendre l'installation de Docker → bloque tout le projet.
2. SQLite ou PGlite (PostgreSQL en WebAssembly) → pas de vraie concurrence, extensions limitées, comportement différent de la production.
3. **`embedded-postgres`** : paquet npm qui embarque les binaires officiels de PostgreSQL et les lance comme un programme ordinaire. Rien à installer à part `pnpm install`.

## Décision proposée
**Option 3**, uniquement en `devDependencies` du backend :
- `pnpm dev` et `pnpm db:migrate` démarrent la base locale dans le dossier `.bdd-locale/` (ignoré par git), port 54329.
- `pnpm test` démarre une base **temporaire** (port libre, mot de passe aléatoire, dossier effacé à la fin).
- En staging et en production : PostgreSQL managé de l'hébergeur (inchangé, ADR 0005). Le code applicatif ne connaît que `DATABASE_URL`.

Justification de la dépendance (règle 10 de CLAUDE.md) :
- **Licence** : MIT (`embedded-postgres`) ; binaires PostgreSQL sous licence PostgreSQL (permissive).
- **Activité** : version publiée suivant PostgreSQL 18.6 ; dépôt `leinelissen/embedded-postgres`.
- **Nécessité** : seule façon d'avoir un vrai PostgreSQL sans action du fondateur.
- Scripts d'installation autorisés explicitement dans `pnpm-workspace.yaml` (`allowBuilds`) : `prisma`, `@prisma/engines`, `@embedded-postgres/windows-x64`.

## Conséquences
- + Aucune installation ; les tests d'intégration tournent sur un vrai PostgreSQL.
- − La version embarquée est **PostgreSQL 18**, la cible de production est PostgreSQL 16 : on n'utilise que des fonctions présentes dans les deux. À revérifier lors du déploiement (tâche 5.04).
- − Le numéro de version du paquet porte la mention « beta » (convention de l'auteur). Outil de développement uniquement : aucun impact en production.
- Si le fondateur installe Docker plus tard, il suffira de pointer `DATABASE_URL` vers ce PostgreSQL : rien d'autre ne change.
