# ADR 0001 — Langage et socle backend

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06

## Contexte
Le backend est le centre de décision (créneaux, réservations, dispatch, commissions). Le fondateur est **débutant** et a indiqué une préférence pour **TypeScript / Node.js**. Les SDK des fournisseurs vocaux, de téléphonie et de Google existent en TypeScript. Le frontend sera en React/Next.js.

## Options
1. **TypeScript / Node.js** : un seul langage du backend au frontend, types partagés entre les outils de l'agent, l'API et le dashboard.
2. **Python (FastAPI)** : excellent écosystème IA, et LiveKit Agents y est le plus mûr. Mais deux langages à apprendre et des types non partagés avec le frontend.

## Décision proposée
**TypeScript strict sur Node.js 22 LTS**, avec :
- **Fastify** (API ; validation des schémas intégrée, documentation claire) ;
- **Zod** (schémas des outils de l'agent et de l'API, partagés dans `shared/`) ;
- **PostgreSQL 16 + Prisma** (migrations versionnées, client typé, très documenté pour les débutants). Les contraintes avancées (`EXCLUDE` anti double réservation) passent par des migrations SQL brutes ;
- **pg-boss** pour les tâches différées (délais du dispatch, rappels) : il s'appuie sur PostgreSQL, sans Redis à opérer ;
- **Vitest** pour les tests ; **pnpm workspaces** pour le monorepo.

Les versions exactes sont figées à la tâche 1.01 de la [ROADMAP](../ROADMAP.md), et les briques complémentaires sont dans [ADR 0012](0012-briques-open-source.md).

## Conséquences
- + Un seul langage, des types de bout en bout, beaucoup d'exemples disponibles.
- + Peu de services à opérer (PostgreSQL seul).
- − Si LiveKit Agents est choisi un jour, son SDK Node est moins mûr que son SDK Python (voir ADR 0002).
- − Prisma gère mal certaines fonctionnalités PostgreSQL (`tstzrange`, `EXCLUDE`) : SQL brut dans les migrations, documenté.
