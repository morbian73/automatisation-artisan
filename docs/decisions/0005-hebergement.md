# ADR 0005 — Hébergement en PaaS dans l'UE

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06

## Contexte
Le fondateur souhaite un **PaaS en UE** : pas de serveur à administrer et des données personnelles hébergées en Europe. Besoins : une application Node.js (API + workers pg-boss), une application Next.js, un PostgreSQL managé avec sauvegardes, HTTPS, et des variables d'environnement pour les secrets.

## Options
| Option | Société | Points forts | Points faibles |
|---|---|---|---|
| **Clever Cloud** | Française | Déploiement par `git push`, Node.js et PostgreSQL managés, données en France, support en français. | Moins d'exemples en ligne que Render. |
| **Scaleway** (Serverless Containers + Managed PostgreSQL) | Française | Données en France, tarifs compétitifs. | Plus technique (conteneurs, réseau) pour un débutant. |
| Render / Railway (région UE) | Américaines | Très simples, beaucoup de tutoriels. | Société soumise au droit américain (Cloud Act) : transfert à documenter. |

## Décision proposée
**Clever Cloud** pour le staging et la production (Node.js + PostgreSQL managé, région France). **Scaleway** en alternative.
En développement local : PostgreSQL via docker-compose.

## Conséquences
- + Données hébergées en France par une société européenne : registre RGPD plus simple.
- + Pas d'administration système.
- − Coût mensuel à confirmer lors de la tâche 5.04 de la [ROADMAP](../ROADMAP.md) : les grilles tarifaires des hébergeurs n'ont pas été vérifiées en Phase 0. L'ordre de grandeur retenu dans [COUTS_ET_RENTABILITE.md](../COUTS_ET_RENTABILITE.md) est une hypothèse.
- − Les fournisseurs vocaux et LLM restent probablement hors UE : l'hébergement ne règle pas tout (voir [RGPD_ET_JURIDIQUE.md](../RGPD_ET_JURIDIQUE.md) §6).
