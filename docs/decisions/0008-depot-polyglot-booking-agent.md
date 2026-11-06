# ADR 0008 — Réutilisation de polyglot-booking-agent

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06
- **Détails** : [AUDIT_DEPOTS.md](../AUDIT_DEPOTS.md)

## Contexte
Agent de réservation multilingue, licence **MIT** réelle (compatible avec un SaaS fermé), mais :
- écrit en **Python** (notre stack est TypeScript) ;
- agenda en CalDAV avec basic auth (inadapté à Google, qui exige OAuth2) ;
- créneaux fixes de 15 min, un seul agenda ;
- bug de fuseau horaire et course possible sans verrou ;
- développé en 2 jours (juillet 2026) puis inactif ; dépendance aiohttp probablement vulnérable.

Sa philosophie est la nôtre : *le LLM converse, il ne décide jamais*.

## Options
1. Traduire le code en TypeScript → peu de gain (le code est court), et les défauts seraient importés avec.
2. **S'inspirer des règles de conception et du harnais d'évaluation.**
3. Ignorer.

## Décision proposée
**Option 2 : S'INSPIRER.**
- Idées retenues : réservation possible uniquement sur un créneau proposé par le backend, qualification obligatoire avant la disponibilité, relecture de l'agenda juste avant l'écriture, dates résolues par le backend, banc d'évaluation (`evals/`).
- **Aucun code repris** (rien à attribuer, donc).

## Conséquences
- + Principes déjà intégrés dans [API.md](../API.md) et [TESTS.md](../TESTS.md).
- − Rien n'est directement réutilisable.
