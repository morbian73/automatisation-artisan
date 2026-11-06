# ADR 0007 — Réutilisation d'OpenFieldService

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06
- **Détails** : [AUDIT_DEPOTS.md](../AUDIT_DEPOTS.md)

## Contexte
OpenFieldService est annoncé comme un outil de gestion d'interventions et de dispatch, sous MIT. L'audit montre :
- la licence MIT est réelle (le README a annoncé l'AGPL jusqu'au 23/09/2026) ;
- mais le serveur dépend de paquets `@clawnify/*` **sans licence** (tous droits réservés) ;
- la stack est Cloudflare Workers + D1 (SQLite) + Preact, éloignée de la nôtre ;
- **il n'y a pas de dispatch** (technicien choisi à la main), pas d'authentification, et des dépendances vulnérables (Hono, Vite).

## Options
1. Reprendre le code → impossible proprement (dépendances propriétaires, stack différente).
2. **S'inspirer du modèle de données.**
3. Ignorer complètement.

## Décision proposée
**Option 2 : S'INSPIRER** des tables jobs, sites et équipements (adresse figée, consignes d'accès, parc de chaudières et chauffe-eau), de l'historique des statuts par triggers et de la numérotation atomique. **Aucun code repris.**

## Conséquences
- + Quelques bonnes idées pour une future fiche « site / équipements » (Phase 4+).
- − Le moteur de dispatch est entièrement à concevoir ([MOTEUR_DISPATCH.md](../MOTEUR_DISPATCH.md)).
