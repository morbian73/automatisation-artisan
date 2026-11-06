# ADR 0006 — Réutilisation de DeskRoute

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06
- **Détails** : [AUDIT_DEPOTS.md](../AUDIT_DEPOTS.md)

## Contexte
DeskRoute (réceptionniste IA, TypeScript, LiveKit, PostgreSQL, Google Calendar, dashboard) est le dépôt fonctionnellement le plus proche du nôtre. Sa licence réelle est l'**AGPL-3.0**. L'article 13 impose de fournir le code source complet de toute version modifiée utilisée par des utilisateurs à distance.

## Options
1. Reprendre des modules (calcul de créneaux, outils, schéma) → tout notre backend devrait passer sous AGPL.
2. Faire tourner DeskRoute comme service séparé → zone grise juridique ; de plus, sa stack (LiveKit auto-hébergé, Clerk, numéros US) ne correspond pas à nos choix.
3. **S'inspirer seulement** des idées et réécrire.
4. Demander une licence commerciale à l'auteur → disproportionné.

## Décision proposée
**Option 3 : S'INSPIRER, aucune ligne de code reprise.** Idées retenues : créneaux opaques proposés par le backend, contrainte `EXCLUDE tstzrange`, ordre « insertion puis lecture » contre les courses, annonce IA, escalade vers un humain, résumé post-appel.
Ignorés : worker vocal LiveKit, téléphonie US, Clerk, dashboard React.

## Conséquences
- + Aucun risque de contamination AGPL.
- − Tout est à écrire, mais le volume réutilisable était faible (pas de dispatch, de commissions, ni de français).
- Règle de travail : on ne consulte pas `research/DeskRoute` pendant l'écriture des modules équivalents (calendrier, outils), pour éviter toute copie involontaire.
