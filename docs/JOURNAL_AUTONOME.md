# Journal du mode autonome

> Ce journal est tenu par Claude Code pendant le travail en autonomie demandé par le fondateur le 2026-11-10.
> Il contient : les décisions prises seul, ce qui tourne avec de faux fournisseurs, ce que le fondateur devra faire lui-même, et les problèmes connus.

## 1. Règles du mode autonome (rappel)
- Tâches de la ROADMAP dans l'ordre ; pour chacune : plan court, code, tests, `pnpm verifier`, commit, fusion dans `main`, coche.
- Aucun compte créé, aucune vraie clé, aucune dépense.
- Quand une tâche demande une action du fondateur : alternative locale (base embarquée, faux fournisseurs), puis on continue.
- On ne contourne jamais les tests.

## 2. Décisions prises seul (à relire)

| Date | Tâche | Décision | Pourquoi |
|---|---|---|---|
| 2026-11-10 | 1.02 | Base de développement et de tests : **PostgreSQL embarqué** (paquet `embedded-postgres`) au lieu de Docker. Voir [ADR 0013](decisions/0013-base-locale-embarquee.md). | Docker n'est pas installé ; il fallait un vrai PostgreSQL sans rien te demander. |
| 2026-11-10 | 1.02 | Version embarquée = PostgreSQL 18 (production prévue : 16). | Seule version fournie par le paquet ; on n'utilise que des fonctions communes. |
| 2026-11-10 | 1.02 | Prisma 7 (dernière version stable ; la 8 n'est qu'en « release candidate »). Colonnes en français dans le code Prisma (`raison_sociale`), comme en base. | Évite une double nomenclature à apprendre. |
| 2026-11-10 | 1.02 | Scripts d'installation autorisés pour 3 paquets (`prisma`, `@prisma/engines`, `@embedded-postgres/windows-x64`) dans `pnpm-workspace.yaml`. | pnpm bloque ces scripts par défaut ; ils sont nécessaires au fonctionnement de Prisma et de la base locale. |
| 2026-11-10 | 1.02 | Nouvelle commande `pnpm initialiser` : crée le fichier `.env` avec des secrets aléatoires (jamais affichés, jamais versionnés). | Tu n'as aucune valeur à inventer ni à copier. |
| 2026-11-10 | 1.03 | Le serveur écoute sur `127.0.0.1` (ton poste uniquement) par défaut ; `pnpm dev` démarre la base, met à jour les tables puis lance le serveur. | Sécurité par défaut et une seule commande à retenir. |
| 2026-11-10 | 1.04 | Tunnel : procédure rédigée avec Cloudflare `cloudflared` (sans compte), non exécutée. | Installer un programme sur ton poste est une action qui te revient. |
| 2026-11-10 | — | Fusion de `tache/1.01-socle-monorepo` dans `main` (avance rapide). | Demandé par le fondateur. |

## 3. Ce qui tourne avec de faux fournisseurs

| Brique | Faux fournisseur utilisé | Pour brancher le vrai |
|---|---|---|

## 4. À faire par le fondateur (dans l'ordre)

_(complété au fil des tâches)_

## 5. Tâches sautées ou partielles

| Tâche | État | Raison |
|---|---|---|
| 1.04 | Partielle | Procédure écrite ([TUNNEL_HTTPS.md](TUNNEL_HTTPS.md)) ; le test « une requête depuis l'extérieur atteint /sante » demande d'installer `cloudflared`. |

## 6. Problèmes connus

- Si on interrompt brutalement les tests (fermeture de la fenêtre), un processus `postgres.exe` du projet peut rester ouvert. Sans gravité : il se ferme au redémarrage du poste, ou via le Gestionnaire des tâches.
- Le poste est très lent quand d'autres programmes saturent le processeur (`pnpm verifier` peut prendre plusieurs minutes).
