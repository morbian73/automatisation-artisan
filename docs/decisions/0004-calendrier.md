# ADR 0004 — Calendrier : Google Calendar API ou Cal.com

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06

## Contexte
Les artisans du pilote utilisent majoritairement Google Agenda sur leur téléphone. Il faut lire leurs disponibilités, calculer des créneaux en tenant compte des horaires, des durées par catégorie et des tampons de trajet, réserver sans double réservation, et faire de même chez les partenaires dans le dispatch. Le calcul des créneaux doit rester **dans notre backend**, puisque c'est le centre de décision.

## Options
1. **Google Calendar API en direct** (bibliothèque officielle `googleapis`) : OAuth par artisan, `freebusy.query` pour l'occupation, `events.insert` pour la réservation. Le calcul des créneaux est fait chez nous.
2. **Cal.com / Cal.diy** (auto-hébergé ou API hébergée) : moteur de disponibilités et de réservation complet. **Changement de licence** : en avril 2026, le dépôt public est passé de l'AGPL-3.0 à **MIT** et a été renommé **Cal.diy** ; les fonctions entreprise sont parties dans un dépôt privé (voir [BRIQUES_OPEN_SOURCE.md](../BRIQUES_OPEN_SOURCE.md)). La licence ne bloque donc plus. Mais Cal.diy est un énorme monorepo à opérer, et son modèle (event types, users) est éloigné du nôtre (catégories, zones, tampons, dispatch partenaires). L'API hébergée de Cal.com est un service payant de plus.
3. **Nylas / Cronofy** (agrégateurs payants) : multi-fournisseurs (Google, Outlook, iCloud), mais coût et dépendance supplémentaires.

## Décision proposée
**Option 1 — Google Calendar API en direct** (paquet `@googleapis/calendar`, `freeBusy.query`), avec :
- un module `calendrier` qui calcule les créneaux par une **fonction pure** testée unitairement (Luxon, fuseau `Europe/Paris`). La logique de `slots.ts` de Cal.diy (MIT) peut servir de référence, voire être adaptée en conservant la notice MIT, après vérification de l'en-tête du fichier ;
- une double protection contre les doubles réservations : revérification freebusy au moment de réserver + **contrainte `EXCLUDE` PostgreSQL** sur nos RDV ;
- Outlook et iCloud repoussés après le pilote (via CalDAV, Microsoft Graph ou un agrégateur, si la demande existe).

## Conséquences
- + Aucune contrainte de licence, aucun coût, maîtrise totale des règles (catégories, tampons, partenaires).
- + Un seul modèle de disponibilité pour l'artisan et ses partenaires.
- − Il faut écrire et tester le calcul des créneaux (fuseaux, changement d'heure) : c'est la partie la plus délicate de la Phase 2.
- − L'application OAuth Google devra passer la **vérification Google** (scope agenda sensible) avant d'ouvrir à des utilisateurs hors liste de test. Pendant le pilote, le mode « test » (utilisateurs déclarés) suffit. À anticiper pour la commercialisation.
