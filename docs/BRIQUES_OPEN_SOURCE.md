# Briques open source réutilisables

> Recherche du **2026-11-06**, au-delà des 4 dépôts du cahier des charges. Les tableaux détaillés (lien, licence vérifiée, dernier commit, popularité, compatibilité TypeScript, mode d'utilisation) sont en annexe A (voix, agenda, dispatch, exemples) et en annexe B (dashboard, authentification, notifications, schémas, compléments).
> Méthode : licence lue dans le fichier LICENSE ou l'API GitHub ; dernier commit = `pushed_at` GitHub, ou historique du dossier pour les exemples ; téléchargements npm de la semaine du 30/10 au 05/11/2026.

## 1. Règles appliquées

- **On installe des bibliothèques maintenues** plutôt que de copier du code.
- **Code adaptable** uniquement sous licence permissive (MIT, Apache-2.0, BSD), en conservant la notice de copyright.
- **AGPL / GPL / LGPL = inspiration seulement** (LGPL : traduire ou copier du code crée une œuvre dérivée, et le risque est disproportionné pour nous).
- Projets **sans commit depuis plus de 12 mois écartés**, sauf justification.
- **Peu de briques** : chaque brique ajoutée doit éviter d'écrire ou d'opérer quelque chose de difficile.

## 2. Constat

Le produit complet n'existe pas en open source. Aucun projet ne combine agent téléphonique en français, réservation sur Google Agenda, dispatch entre artisans partenaires et suivi des commissions. Les morceaux génériques existent tous, en revanche, sous forme de bibliothèques mûres. Ce qui reste à écrire est notre cœur métier : calcul des créneaux, outils de l'agent, moteur de dispatch et commissions.

Faits nouveaux relevés pendant la recherche :
- **Cal.com est devenu Cal.diy sous licence MIT** (avril 2026, v6.4), alors qu'il était sous AGPL-3.0. Sa logique de créneaux devient adaptable (voir ADR [0004](decisions/0004-calendrier.md)).
- **L'API Adresse (BAN) a migré vers la Géoplateforme de l'IGN** : il faut coder sur `data.geopf.fr/geocodage`. L'ancienne URL était annoncée arrêtée fin janvier 2026 ; elle répondait encore le 06/11/2026.
- Le **SDK serveur Vapi n'a aucune licence déclarée**, tout comme les exemples officiels de Vapi.
- **Better Auth** maintient désormais aussi Auth.js, et a rejoint Vercel en juillet 2026 (licence toujours MIT). **Lucia est déprécié.**
- **Odoo Field Service** fait partie d'Odoo **Enterprise** (propriétaire), pas de la version LGPL.

## 3. Recommandation : les briques que l'on utilise

### Backend (TypeScript / Node.js 22)
| Besoin | Brique | Licence | Mode | Pour quoi faire |
|---|---|---|---|---|
| Serveur HTTP | **Fastify** | MIT | Bibliothèque | API, outils de l'agent, webhooks ([ADR 0001](decisions/0001-langage-backend.md)) |
| Validation | **Zod** | MIT | Bibliothèque | Schémas des outils de l'agent, de l'API et des formulaires, partagés dans `shared/` |
| Base de données | **Prisma** + PostgreSQL 16 | Apache-2.0 / PostgreSQL | Bibliothèque | Modèle, migrations ; la contrainte `EXCLUDE tstzrange` est écrite en SQL brut dans une migration |
| Tâches différées | **pg-boss** | MIT | Bibliothèque | Délais du dispatch, passage au partenaire suivant, rappels SMS. Aucun Redis à opérer |
| Dates et fuseaux | **Luxon** | MIT | Bibliothèque | Calcul des créneaux en `Europe/Paris`, changements d'heure |
| Agenda | **@googleapis/calendar** | Apache-2.0 | Bibliothèque | OAuth, `freeBusy`, création d'événements ([ADR 0004](decisions/0004-calendrier.md)) |
| Authentification | **Better Auth** (plugins `organization` + `magicLink`, adaptateur Prisma) | MIT | Bibliothèque | Comptes artisans, multi-entreprise, rôles, connexion par lien magique |
| Agent vocal | **@elevenlabs/elevenlabs-js** (plan B : **retell-sdk**, Apache-2.0) | MIT | Bibliothèque | Vérification des webhooks post-appel, gestion de l'agent par API ([ADR 0002](decisions/0002-fournisseur-vocal.md)) |
| Téléphonie et SMS | **twilio-node** | MIT | Bibliothèque | Numéro, transfert, SMS ([ADR 0003](decisions/0003-telephonie.md)) |
| E-mail | **Brevo** (API REST via `fetch`) + **React Email** | Service / MIT | Service + bibliothèque | E-mails transactionnels (société française) |
| Géographie | **Géoplateforme IGN** (`data.geopf.fr/geocodage`) + **geo.api.gouv.fr** | Services publics gratuits | API HTTP | Géocodage des adresses, communes et codes INSEE des zones |
| Tests | **Vitest** (+ Playwright en Phase 4) | MIT / Apache-2.0 | Bibliothèque | Tests unitaires, d'intégration et E2E |

### Frontend (Next.js)
| Besoin | Brique | Licence | Mode | Pour quoi faire |
|---|---|---|---|---|
| Framework | **Next.js** | MIT | Bibliothèque | Dashboard artisan, admin, page mission `/mission/[jeton]` dans un seul projet |
| Composants | **shadcn/ui** (+ Tailwind) | MIT | Code copié dans le projet (c'est son principe, licence permissive) | Formulaires, menus, cartes ; partir du « dashboard block » officiel |
| Tableaux | **TanStack Table** | MIT | Bibliothèque | Listes d'appels, RDV, missions, commissions |
| Calendrier | **FullCalendar**, version **standard** uniquement | MIT | Bibliothèque | Vue semaine des RDV ; **ne pas** utiliser les plugins premium (`resource`, `timeline`) |

### Inspiration (aucune dépendance)
| Source | Licence | Ce qu'on en tire |
|---|---|---|
| Cal.diy `packages/features/schedules/lib/slots.ts` | MIT | Algorithme de créneaux (durées, tampons, délai de prévenance). Code adaptable avec la notice MIT, **après vérification de l'en-tête du fichier** |
| LiveKit Agents `examples/frontdesk` | Apache-2.0 | Scénario de réceptionniste qui prend des RDV + banc de 10 scénarios simulés (dont appelants malveillants) → modèle pour [TESTS.md](TESTS.md) |
| openai-agents-js `examples/realtime-twilio` | MIT | Exemple TypeScript de function calling au téléphone |
| OCA Field Service, ERPNext, Easy!Appointments | AGPL / GPL | Lecture du modèle de données uniquement |

### Écartés explicitement
Clerk (données aux États-Unis), Lucia (déprécié), Tremor (inactif depuis plus de 12 mois), Schedule-X (glisser-déposer payant), plugins premium de FullCalendar, Novu (open core, MongoDB + Redis), BullMQ (exige Redis), XState (trop complexe pour le pilote : un enum de statuts + une fonction de transition suffisent), Pipecat / Vocode / Bolna (Python, à opérer soi-même), LiveKit Agents JS (trop complexe pour le MVP, gardé pour une V2), SDK Vapi (pas de licence), anciennes versions AGPL de Cal.com, rrule (inactif, inutile).

## 4. Points à vérifier avant d'installer

1. Licence du **SDK Brevo** (badge MIT mais aucun fichier LICENSE) → on appelle l'API REST avec `fetch`, ce qui règle la question.
2. En-tête de licence de `slots.ts` dans Cal.diy avant toute adaptation.
3. Statut définitif de l'ancienne API Adresse (on code de toute façon sur la Géoplateforme).
4. Versions exactes à figer à la tâche 1.01 de la [ROADMAP](ROADMAP.md) (`pnpm audit` à chaque ajout).

Décision formalisée dans l'[ADR 0012](decisions/0012-briques-open-source.md).

---

# Annexes — rapports détaillés


## Annexe A — Voix, agenda, dispatch, exemples d'agents


*Recherche du 2026-11-06. Cible : SaaS commercial fermé avec un backend TypeScript/Node.js (Fastify, PostgreSQL + Prisma, pg-boss) et un agent vocal hébergé. Fondateur débutant, donc le moins de briques possible.*

### Méthode et conventions

- **Licence** : relevée dans le champ `license` de l'API GitHub (détection du fichier LICENSE), complétée quand il le fallait par le fichier LICENSE lui-même, le manifeste ou le champ `license` du registre npm.
- **Dernier commit** : c'est le `pushed_at` de l'API GitHub, c'est-à-dire le dernier push sur n'importe quelle branche. Pour les exemples (brique 4), j'ai vérifié le dernier commit qui touche le dossier concerné.
- **Popularité** : étoiles GitHub au 2026-11-06. Pour les bibliothèques, téléchargements npm de la semaine du 2026-10-30 au 2026-11-05 (api.npmjs.org).
- **Modes d'utilisation** :
  - **Bibliothèque à installer** : dépendance npm, utilisée telle quelle.
  - **Code à adapter** : on peut copier et modifier le code. Réservé aux licences permissives, en conservant l'avis de copyright.
  - **Simple inspiration** : lecture des idées et des modèles de données, sans copier de code.
- **Licences copyleft** :
  - **AGPL et GPL** : simple inspiration. Avec l'AGPL, un service accessible par le réseau qui intègre du code dérivé doit publier ses sources. Avec la GPL, toute distribution (application, binaire on-premise) impose la même obligation.
  - **LGPL** : l'obligation de publier ne se déclenche qu'en cas de distribution, pas pour un simple usage SaaS. Mais copier ou traduire du code LGPL (par exemple du Python Odoo vers du TypeScript) crée une œuvre dérivée de ce code. Dès que le code sort de vos serveurs (application mobile, installation chez un client, revente ou audit de la société), ces parties doivent être publiées sous LGPL. Le risque juridique et le coût d'audit sont disproportionnés pour un débutant. D'où « inspiration seulement ».

---

### 1. Agent vocal et téléphonie

Point clé pour un débutant : avec un agent hébergé (Vapi ou Retell), le backend n'a pas besoin de framework vocal. Il expose simplement des routes HTTP (webhooks « tool calls ») que la plateforme appelle. Le SDK serveur ne sert qu'à trois choses : typer les messages, vérifier la signature des webhooks et piloter l'API (créer un agent, un numéro, lancer des appels).

| Candidat | Lien | Licence | Dernier commit | Popularité | TS/Node | Mode d'utilisation | Verdict |
|---|---|---|---|---|---|---|---|
| **retell-sdk** (SDK serveur officiel Retell AI) | https://github.com/RetellAI/retell-typescript-sdk · npm `retell-sdk` v6.2.18 | **Apache-2.0** (API GitHub et npm) | 2026-11-06 | 61 étoiles · ~301 000 téléchargements/sem. | TypeScript natif | Bibliothèque à installer | ✅ Licence claire, très actif, contient un utilitaire de vérification de signature des webhooks |
| **@vapi-ai/server-sdk** (SDK serveur officiel Vapi) | https://github.com/VapiAI/server-sdk-typescript · npm v3.0.0 | ⚠️ **AUCUNE licence** : pas de fichier LICENSE à la racine, champ `license` absent sur npm et null sur l'API GitHub | 2026-11-06 | 123 étoiles · ~250 000 téléchargements/sem. | TypeScript natif (généré par Fern) | Bibliothèque à installer, sous réserve des CGU de Vapi | ⚠️ Utilisable comme client de leur service, mais sans licence le code reste juridiquement « tous droits réservés ». Pour Vapi, on peut aussi s'en passer (webhooks reçus en HTTP + validation zod) |
| **LiveKit Agents JS** (framework d'agent vocal auto-hébergé, SIP possible) | https://github.com/livekit/agents-js · npm `@livekit/agents` v1.9.5 | **Apache-2.0** | 2026-11-06 | 959 étoiles · ~1,27 M téléchargements/sem. | TypeScript natif | Bibliothèque à installer | 🔶 Excellente, mais il faut opérer soi-même l'agent, le STT/TTS/LLM et le SIP. Trop complexe pour un pilote mené par un débutant. À garder pour une v2 (coût par minute, souveraineté) |

Briques écartées ou annexes, vérifiées :
- **twilio-node** (https://github.com/twilio/twilio-node) : MIT, push du 2026-11-06, 1 545 étoiles, ~9,4 M téléchargements/sem., TypeScript. Utile seulement si vous achetez ou importez vous-même un numéro français chez Twilio (dossier réglementaire) ou si vous transférez l'appel vers l'artisan. Vapi et Retell savent importer un numéro Twilio sans code.
- **@elevenlabs/elevenlabs-js** (https://github.com/elevenlabs/elevenlabs-js) : MIT, push du 2026-11-06, 450 étoiles, ~1,37 M téléchargements/sem. À n'utiliser que si l'on choisit ElevenLabs Agents comme plateforme.
- **Pipecat** (https://github.com/pipecat-ai/pipecat) : BSD-2-Clause, push du 2026-11-06, 17 098 étoiles, mais **en Python**. Écarté pour une stack TypeScript, et c'est un framework à opérer soi-même.
- **Vocode, Bolna** : non retenus (limite de 3 candidats ; frameworks Python à opérer soi-même). Leur activité récente n'a pas été vérifiée.

**Recommandation brique 1**
- **Choix : Retell AI (plateforme hébergée) + `retell-sdk`.** La licence Apache-2.0 est vérifiée, le SDK est typé, et la vérification de signature des webhooks est fournie.
- **Alternative : Vapi**, sans dépendre du SDK au départ : routes Fastify qui reçoivent les messages `tool-calls` et répondent avec un résultat par appel (format décrit dans la doc Vapi), validées avec zod. Avant d'intégrer `@vapi-ai/server-sdk`, demandez à Vapi de clarifier sa licence.
- À valider en test réel, ce que je n'ai pas fait : la qualité de la voix et de la reconnaissance en français (accents, bruit de chantier, numéros de téléphone dictés) sur les deux plateformes.

---

### 2. Réservation et agenda

Architecture conseillée, la plus simple :
1. Appel à **Google Calendar `freeBusy.query`** : on envoie `timeMin`, `timeMax`, `timeZone` et `items`, on reçoit les plages occupées (`busy`). Un des scopes suivants suffit : `calendar.freebusy`, `calendar.events.freebusy`, `calendar.readonly` ou `calendar`.
2. Soustraction de ces plages des horaires de travail, calculée par **votre propre fonction d'environ 50 lignes**, avec Luxon et le fuseau `Europe/Paris`.
3. Insertion de la réservation en base, protégée par une **contrainte EXCLUDE**, **puis** création de l'événement Google.

| Candidat | Lien | Licence | Dernier commit | Popularité | TS/Node | Mode d'utilisation | Verdict |
|---|---|---|---|---|---|---|---|
| **@googleapis/calendar** (client officiel Google, version allégée de `googleapis`) | https://github.com/googleapis/google-api-nodejs-client · npm `@googleapis/calendar` v20.1.0 | **Apache-2.0** | 2026-10-30 | 12 287 étoiles (monorepo) · ~1,40 M téléchargements/sem. (le paquet complet `googleapis` : ~13,4 M) | Types inclus · Node ≥ 22 | Bibliothèque à installer | ✅ Préférer ce paquet au paquet complet `googleapis`, beaucoup plus lourd |
| **Luxon** (dates et fuseaux horaires) | https://github.com/moment/luxon | **MIT** | 2026-08-09 | 16 458 étoiles · ~58 M téléchargements/sem. | JS avec types `@types/luxon` | Bibliothèque à installer | ✅ API simple, gère bien les passages heure d'été et heure d'hiver avec `Europe/Paris`. Alternative : date-fns v4 + `@date-fns/tz` (https://github.com/date-fns/tz, MIT, push du 2026-05-21) |
| **Cal.diy, ex-Cal.com** (moteur de créneaux : `packages/features/schedules/lib/slots.ts` et `date-ranges.ts`) | https://github.com/calcom/cal.diy (l'URL `calcom/cal.com` y redirige) | **MIT** (fichier LICENSE vérifié : « Copyright (c) 2020-present Cal.com, Inc. ») | 2026-11-03 | 49 751 étoiles | TypeScript | Code à adapter (quelques fonctions) ou simple inspiration | 🔶 **Changement majeur** : en avril 2026 (v6.4), le dépôt public est passé de l'AGPL-3.0 à MIT et a été renommé Cal.diy, les fonctions entreprise ayant été déplacées dans un dépôt privé. On peut donc reprendre la logique des créneaux en gardant l'avis MIT. Le monorepo reste énorme : ne pas l'auto-héberger, s'en servir comme référence |

**Technique anti double réservation (fonction native de PostgreSQL, licence PostgreSQL)**

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Booking"
  ADD CONSTRAINT booking_no_overlap
  EXCLUDE USING gist ("artisanId" WITH =, tstzrange("startsAt","endsAt",'[)') WITH &&)
  WHERE (status <> 'CANCELLED');
```

- La documentation PostgreSQL 18 (section 8.17.10) donne ce modèle : `EXCLUDE USING GIST (room WITH =, during WITH &&)` avec `btree_gist`.
- **Prisma ne gère pas les contraintes EXCLUDE** dans `schema.prisma` (issues prisma/prisma #17514 et #27975 toujours ouvertes). Il faut donc créer une migration avec `prisma migrate dev --create-only` et y ajouter le SQL à la main. Attention : l'introspection les voit à tort comme de simples index GiST.
- Côté code, il suffit d'intercepter l'erreur PostgreSQL `23P01` (exclusion_violation) et de proposer un autre créneau.
- Les verrous advisory (`pg_advisory_xact_lock(artisanId)`) sont un complément possible pour sérialiser la séquence « vérifier Google puis insérer », mais la contrainte EXCLUDE suffit comme garantie finale.

Écarté : **rrule** (https://github.com/jkbrzt/rrule). Licence « NOASSERTION » sur GitHub, à vérifier, et dernier push le 2024-06-27, soit plus de 12 mois. Inutile ici de toute façon : Google développe lui-même les événements récurrents (`freeBusy`, ou `events.list` avec `singleEvents=true`), et les horaires de travail se stockent comme une simple table jour, début et fin.

**Recommandation brique 2**
- **Choix : `@googleapis/calendar` (`freeBusy`) + Luxon + contrainte EXCLUDE `tstzrange`.** C'est la seule vraie garantie contre la double réservation.
- **Alternative : date-fns v4 + `@date-fns/tz`** à la place de Luxon, et la logique de `slots.ts` de Cal.diy (MIT) si la fonction maison devient trop complexe (durées variables, temps tampon, délai minimum de prévenance).

---

### 3. Dispatch, interventions et field service

Rappel : un « dispatch séquentiel » se réduit à une boucle de jobs. On contacte le partenaire n°1 avec un délai de réponse T. S'il ne répond pas, un job programmé à T passe au n°2, et ainsi de suite. La commission s'enregistre dans une table `Referral` à l'acceptation.

| Candidat | Lien | Licence | Dernier commit | Popularité | TS/Node | Mode d'utilisation | Verdict |
|---|---|---|---|---|---|---|---|
| **pg-boss** (file de jobs sur PostgreSQL) | https://github.com/timgit/pg-boss · npm v12.38.1 | **MIT** | 2026-11-06 | 4 126 étoiles · ~4,5 M téléchargements/sem. | TypeScript natif · **Node ≥ 22.12** | Bibliothèque à installer (déjà dans la stack) | ✅ Jobs différés (`startAfter`), relances, dédoublonnage (`singletonKey`), tout dans la même base : aucune infrastructure en plus |
| **XState** (machines à états) | https://github.com/statelyai/xstate | **MIT** | 2026-11-06 | 30 412 étoiles · ~8,6 M téléchargements/sem. | TypeScript natif | Bibliothèque à installer (optionnelle) | 🔶 Puissante mais la courbe d'apprentissage est réelle. Pour un pilote, une colonne `status` (enum Prisma) + une fonction `transition(from, to)` qui refuse les transitions interdites suffit. XState à envisager si le workflow se complexifie |
| **OCA Field Service** (modules Odoo communautaires) | https://github.com/OCA/field-service (branche 19.0) | **AGPL-3.0** (fichier LICENSE et manifeste `fieldservice` : « AGPL-3 ») | 2026-11-06 | 204 étoiles | Python/Odoo, sans rapport avec Node | Simple inspiration | 📖 Bon référentiel pour le **modèle de données** : ordres d'intervention, zones, équipes, étapes, affectation. Ne pas copier de code (AGPL) |

Écartés, avec vérifications :
- **BullMQ** (https://github.com/taskforcesh/bullmq) : MIT, push du 2026-11-06, 9 575 étoiles. Excellent, mais exige **Redis**, une brique de plus à exploiter. pg-boss couvre le besoin.
- **Odoo Field Service (`industry_fsm`)** : contrairement à l'hypothèse du brief, ce module n'est **pas LGPL**. Il fait partie d'**Odoo Enterprise**, sous licence propriétaire. Je l'ai déduit de réponses du forum Odoo et de modules tiers du store qui exigent « Odoo Enterprise Edition », pas de la documentation officielle. Le cœur d'Odoo Community, lui, est en LGPL-3 : inspiration seulement (voir la méthode).
- **Frappe/ERPNext** (https://github.com/frappe/erpnext) : **GPL-3.0**, push du 2026-11-06, 41 031 étoiles, Python. Inspiration seulement.
- **OpenFieldService** : non évalué (limite de 3 candidats, aucun dépôt de référence identifié).

**Recommandation brique 3**
- **Choix : pg-boss** pour les délais et la séquence partenaire n°1 → n°2 → n°3, + statut en enum Prisma + table `Referral` pour la commission.
- **Alternative : XState** pour modéliser explicitement les états de la mission (`PROPOSED` → `ACCEPTED`/`DECLINED`/`EXPIRED` → `DONE` → `INVOICED`), dès que les cas particuliers se multiplient. Le modèle OCA sert de lecture pour les entités métier.

---

### 4. Exemples d'agents téléphoniques de prise de rendez-vous

| Candidat | Lien | Licence | Dernier commit | Popularité | TS/Node | Mode d'utilisation | Verdict |
|---|---|---|---|---|---|---|---|
| **OpenAI Agents JS : `examples/realtime-twilio`** (et `realtime-twilio-sip`) | https://github.com/openai/openai-agents-js/tree/main/examples/realtime-twilio | **MIT** | Dossier modifié le 2026-11-06 | 3 985 étoiles (dépôt) | TypeScript natif | Code à adapter | ✅ Meilleur exemple TS à jour : appel Twilio relié à un agent temps réel qui appelle des outils (function calling). Utile pour comprendre le flux, même si vous restez sur Retell ou Vapi |
| **LiveKit Agents : `examples/frontdesk`** (réceptionniste qui prend des rendez-vous) | https://github.com/livekit/agents/tree/main/examples/frontdesk | **Apache-2.0** | Dossier modifié le 2026-10-22 | 15 116 étoiles (dépôt) | Python | Code à adapter (logique et prompts) ou inspiration | ✅ Cas d'usage le plus proche du vôtre : liste des créneaux, collecte des coordonnées, réservation (Cal.com ou faux calendrier), **plus un banc de simulation de 10 scénarios dont des appelants malveillants et des tests**. À transposer en tests de vos outils |
| **Vapi examples : `assistants/healthcare_scheduling`** (secrétariat médical) | https://github.com/VapiAI/examples/tree/main/assistants/healthcare_scheduling | ⚠️ **AUCUNE licence** (pas de fichier LICENSE, null sur l'API) | Dossier modifié le 2025-12-05 | 11 étoiles | JSON d'assistant + workflow n8n (pas de serveur TS) | Simple inspiration | 📖 Intéressant pour le **découpage des outils** : `check…` (disponibilité) et `book…` (réservation) avec leurs paramètres, ainsi que pour le prompt et la reprogrammation ou l'annulation. Ne pas copier (aucune licence) |

Écartés pour cause d'inactivité de plus de 12 mois (vérifiée) :
- **twilio-samples/speech-assistant-openai-realtime-api-node** : MIT, 363 étoiles, dernier push le 2025-09-02.
- **openai/openai-realtime-twilio-demo** : MIT, 535 étoiles, dernier push le 2024-12-30. Remplacé de fait par l'exemple d'openai-agents-js.
- **RetellAI/retell-custom-llm-node-demo** : Apache-2.0, 52 étoiles, dernier push le 2024-09-23.

Autre option active non retenue (limite de 3) : **pipecat-ai/pipecat-examples**, BSD-2-Clause, push du 2026-11-04, 404 étoiles, en Python.

**Recommandation brique 4**
- **Choix : `livekit/agents/examples/frontdesk`**, pour le scénario métier et la démarche de tests par simulation.
- **Alternative : `openai-agents-js/examples/realtime-twilio`**, pour un exemple TypeScript de function calling au téléphone.

---

### Ce qui n'a pas pu être vérifié

- **Licence du SDK Vapi** et de **VapiAI/examples** : aucune licence trouvée nulle part. À demander à Vapi par écrit.
- **Cal.diy** : je n'ai pas vérifié s'il reste des sous-dossiers ou des en-têtes de fichiers sous une autre licence. Le fichier LICENSE racine est MIT et Cal.com annonce que les fonctions entreprise ont été retirées. Contrôler l'en-tête de `slots.ts` et de `date-ranges.ts` avant toute reprise.
- **Odoo `industry_fsm` = Enterprise** : établi par le forum et les modules tiers, pas par la page officielle de comparaison des éditions.
- **Licence de rrule** (« NOASSERTION ») : non vérifiée en détail, sans importance puisque le projet est écarté.
- **Téléchargements npm** non relevés : BullMQ, `@date-fns/tz`. Champ `engines` de `@livekit/agents` absent du registre.
- **« Dernier commit »** = `pushed_at` (toutes branches), sauf pour les dossiers d'exemples, vérifiés commit par commit.
- **Non testé** : qualité du français (STT et TTS) chez Retell et Vapi, tarifs, disponibilité de numéros français. Aucune installation ni exécution de code n'a été faite.
- **Vocode, Bolna, OpenFieldService** : non évalués.

### Sources (consultées le 2026-11-06)

- API GitHub, `api.github.com/repos/…` : livekit/agents-js, livekit/agents, pipecat-ai/pipecat, VapiAI/server-sdk-typescript, VapiAI/examples, RetellAI/retell-typescript-sdk, twilio/twilio-node, elevenlabs/elevenlabs-js, googleapis/google-api-nodejs-client, calcom/cal.com (redirige vers calcom/cal.diy), moment/luxon, date-fns/tz, jkbrzt/rrule, timgit/pg-boss, taskforcesh/bullmq, statelyai/xstate, OCA/field-service, frappe/erpnext, openai/openai-agents-js, twilio-samples/speech-assistant-openai-realtime-api-node, openai/openai-realtime-twilio-demo, RetellAI/retell-custom-llm-node-demo, pipecat-ai/pipecat-examples
- Historique des dossiers : `api.github.com/repos/livekit/agents/commits?path=examples/frontdesk`, `…/openai/openai-agents-js/commits?path=examples/realtime-twilio`, `…/VapiAI/examples/commits?path=assistants/healthcare_scheduling`
- Fichiers : https://github.com/calcom/cal.diy/blob/main/LICENSE · https://github.com/calcom/cal.diy/tree/main/packages/features/schedules/lib · https://raw.githubusercontent.com/OCA/field-service/19.0/fieldservice/__manifest__.py · https://github.com/VapiAI/server-sdk-typescript · https://github.com/VapiAI/examples
- Registre npm (`registry.npmjs.org/<paquet>/latest`) : @vapi-ai/server-sdk, retell-sdk, @livekit/agents, @googleapis/calendar, pg-boss
- Téléchargements npm (`api.npmjs.org/downloads/point/last-week/<paquet>`) : @vapi-ai/server-sdk, retell-sdk, @livekit/agents, twilio, @elevenlabs/elevenlabs-js, @googleapis/calendar, googleapis, luxon, pg-boss, xstate
- Passage de Cal.com à la licence MIT : https://cal.com/fr/blog/cal-diy-open-source-to-closed-source · https://alternativeto.net/news/2026/4/cal-com-is-going-closed-source-with-a-major-shift-in-its-license-strategy/
- Odoo FSM : https://www.odoo.com/de_DE/forum/hilfe-1/field-service-upgrade-267885 · https://apps.odoo.com/apps/modules/19.0/fsm_quick_products
- Google Calendar freeBusy : https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query
- PostgreSQL, contraintes sur les plages : https://www.postgresql.org/docs/current/rangetypes.html
- Prisma et contraintes EXCLUDE : https://github.com/prisma/prisma/issues/17514 · https://github.com/prisma/prisma/issues/27975
- Vapi, outils : https://docs.vapi.ai/gpt-live/tools.md

---

## Annexe B — Dashboard, authentification, notifications, schémas


**Date de recherche et de consultation des sources : 2026-11-06.**
**Stack cible :** Node.js/TypeScript (Fastify), PostgreSQL + Prisma, Next.js (espace artisan, page mission partenaire via lien à usage unique, espace admin), PaaS UE, RGPD.
**Méthode :** pour chaque dépôt, l'API GitHub (`api.github.com/repos/...`) donne la licence SPDX, les étoiles et `pushed_at`. `pushed_at` est la date du dernier push sur une branche. C'est un bon indicateur du dernier commit, mais pas exactement la même chose. Les téléchargements viennent de `api.npmjs.org/downloads/point/last-week/...` (semaine du 2026-10-30 au 2026-11-05). Quand c'était possible, le fichier LICENSE a été lu directement. Aucun code n'a été installé ni exécuté.

**Règle de licence pour un SaaS fermé :**
- **MIT, ISC, Apache-2.0, BSD :** on peut installer ou reprendre le code. On garde la mention de copyright dans le code repris. Avec Apache-2.0, on garde aussi le fichier NOTICE s'il existe.
- **AGPL, GPL :** inspiration seulement. On ne copie aucun code.
- **Dossiers `ee/` ou `enterprise/` :** licence commerciale. On n'y touche pas.

---

### 1. Dashboard admin et artisan (UI, tableaux, calendrier)

#### 1a. Composants UI et starters

| Candidat | Lien | Licence | Dernier commit (push) | Popularité | TS/Node | Mode d'utilisation | Verdict |
|---|---|---|---|---|---|---|---|
| **shadcn/ui** | https://github.com/shadcn-ui/ui | MIT | 2026-11-06 | 127 513 ★ ; pas de paquet npm unique (une CLI copie les composants dans le projet) | TS natif, Next.js App Router, Tailwind | Code à adapter (les composants sont copiés dans votre dépôt et vous appartiennent) | **Retenu.** C'est le standard de fait, et le code copié ne dépend d'aucun fournisseur. Il propose des « blocks » de dashboard prêts à l'emploi. |
| **Mantine** | https://github.com/mantinedev/mantine | MIT | 2026-11-04 | 31 914 ★ ; @mantine/core 3,6 M/sem. | TS natif | Bibliothèque à installer | **Alternative.** Très complète (formulaires, dates, notifications) et sans Tailwind. On a moins de code à maintenir, mais moins de contrôle. |
| Refine | https://github.com/refinedev/refine | MIT (cœur) | 2026-09-10 | 36 006 ★ ; @refinedev/core 398 k/sem. | TS natif | Bibliothèque à installer (framework CRUD) | Écarté pour un débutant : il ajoute une couche d'abstraction (data providers). Il existe une offre Enterprise séparée, dont la licence n'a pas été vérifiée en détail. |
| react-admin | https://github.com/marmelab/react-admin | MIT (cœur) | 2026-11-05 | 26 989 ★ ; 225 k/sem. | TS | Bibliothèque à installer | Écarté : il est pensé pour une SPA React avec Material UI, pas pour Next.js App Router. Les modules « Enterprise Edition » sont payants (non vérifié en détail). |
| Tremor (composants copier-coller et @tremor/react) | https://github.com/tremorlabs/tremor ; https://github.com/tremorlabs/tremor-npm | Apache-2.0 (LICENSE GitHub). Le champ `license` sur npm indique MIT : il y a une incohérence. | 2025-10-10 (tremor) ; 2025-01-13 (tremor-npm) | 3 689 ★ / 16 462 ★ ; @tremor/react 530 k/sem. | TS | Bibliothèque ou code à adapter | **Écarté** : plus de 12 mois sans push. Vercel a racheté Tremor en janvier 2025. Pour les graphiques, préférez les « charts » de shadcn/ui (Recharts). |
| Starter **Kiranism/next-shadcn-dashboard-starter** | https://github.com/Kiranism/next-shadcn-dashboard-starter | MIT | 2026-11-03 | 7 234 ★ | Next.js 16, React 19, TS, shadcn/ui, TanStack Table, Zod | Code à adapter | Utile comme point de départ ou référence de structure. **Attention :** il utilise **Clerk** pour l'authentification (données hébergées aux États-Unis, voir §2), qu'il faudra remplacer par Better Auth. Il ajoute aussi Sentry, kbar, Zustand… À élaguer. |

#### 1b. Tableaux de données

| Candidat | Lien | Licence | Dernier commit | Popularité | TS/Node | Mode | Verdict |
|---|---|---|---|---|---|---|---|
| **TanStack Table** | https://github.com/TanStack/table | MIT | 2026-11-02 | 28 550 ★ ; @tanstack/react-table 34,9 M/sem. | TS natif, sans interface imposée (headless) | Bibliothèque à installer | **Retenu.** Le composant « Data Table » de shadcn/ui est construit dessus. Il n'y a pas vraiment d'alternative à envisager. |

#### 1c. Calendriers d'affichage

| Candidat | Lien | Licence | Dernier commit | Popularité | TS/Node | Mode | Verdict |
|---|---|---|---|---|---|---|---|
| **FullCalendar** (Standard) | https://github.com/fullcalendar/fullcalendar | MIT pour le dépôt standard. **Premium (licence commerciale, à partir de 480 $) : Timeline View, Vertical Resource View et rendu imprimable.** | 2026-11-04 (v7.1.4 publiée le 2026-11-03 selon la page Pricing) | 20 751 ★ ; @fullcalendar/core 3,9 M/sem. | TS, composant React officiel | Bibliothèque à installer | **Retenu.** Les vues mois, semaine et liste ainsi que le glisser-déposer sont gratuits. N'installez **jamais** de paquet `@fullcalendar/resource-*` ou `timeline` sans licence. |
| **react-big-calendar** | https://github.com/jquense/react-big-calendar | MIT | 2026-06-01 | 8 763 ★ ; 1,56 M/sem. | JS avec types | Bibliothèque à installer | **Alternative.** Entièrement MIT, mais moins activement maintenue. |
| Schedule-X | https://github.com/schedule-x/schedule-x | MIT pour le cœur | 2026-11-06 | 2 609 ★ ; @schedule-x/calendar 275 k/sem. | TS natif | Bibliothèque à installer | Écarté : **depuis la v4, le glisser-déposer, le redimensionnement et la vue ressources sont Premium (payants)**. La version gratuite sert à l'affichage seul. |

**Recommandation (brique 1)**
- **Choix :** shadcn/ui, TanStack Table (son « Data Table ») et FullCalendar Standard (MIT, plugins gratuits uniquement). Pour démarrer, partez du « dashboard block » officiel de shadcn ou du starter Kiranism, en retirant Clerk.
- **Alternative :** Mantine (si vous ne voulez pas de Tailwind) et react-big-calendar.
- **Trois espaces :** un seul projet Next.js avec trois groupes de routes, `/(artisan)`, `/(admin)` et `/mission/[token]`. La page partenaire est publique et accessible via un jeton aléatoire à usage unique stocké haché en base. Elle n'a pas besoin d'un compte.

---

### 2. Authentification

| Candidat | Lien | Licence | Dernier commit | Popularité | TS/Node | Mode | Verdict |
|---|---|---|---|---|---|---|---|
| **Better Auth** | https://github.com/better-auth/better-auth | **MIT** (LICENSE.md lu : « Copyright (c) 2024-present Bereket Engida », sans exception) | 2026-11-06 | 30 626 ★ ; 18,7 M/sem. (chiffre de l'API npm) | TS natif. Adaptateur Prisma. **Guide Fastify officiel** (route catch-all `/api/auth/*`). Next.js. | Bibliothèque à installer (auto-hébergée, données dans **votre** PostgreSQL) | **Retenu.** Plugin **organization** : multi-organisations, rôles owner/admin/member, rôles personnalisés (access control), invitations, équipes. Plugin **magic link** pour les liens par e-mail. Contexte : il reprend la maintenance d'Auth.js depuis le 2025-09-22, et l'équipe a **rejoint Vercel** (annonce du 2026-07-07). L'annonce ne mentionne pas de changement de licence. |
| Auth.js / NextAuth.js | https://github.com/nextauthjs/next-auth | ISC | 2026-07-22 | 28 375 ★ ; next-auth 9,3 M/sem. | TS | Bibliothèque à installer | Écarté pour un nouveau projet : il est désormais **sous l'égide de Better Auth**, qui le maintient (correctifs de sécurité) et recommande Better Auth pour les nouveaux projets. Il n'a pas de gestion native des organisations et rôles. |
| Lucia | https://github.com/lucia-auth/lucia | MIT | 2026-08-08 (le dépôt est maintenant une ressource pédagogique) | 10 448 ★ ; lucia 691 k/sem. (projets existants) | TS | Simple inspiration | **Écarté** : la bibliothèque v3 est dépréciée (support terminé en mars 2025). Le projet est devenu un guide pour « implémenter l'auth soi-même ». |
| Supabase Auth (GoTrue) | https://github.com/supabase/auth | MIT (dépôt Go) | 2026-11-06 | 2 594 ★ ; @supabase/supabase-js 67,9 M/sem. | Serveur en Go, SDK en JS/TS | Service SaaS (ou auto-hébergé, plus complexe) | **Alternative « service ».** Régions UE : **Paris (eu-west-3)**, Francfort, Irlande, Stockholm. Ne choisissez pas « Europe » de façon générique (cela peut tomber à Londres ou Zurich). Cela ajoute un fournisseur et un second modèle d'utilisateurs hors de votre Prisma. |
| Clerk | https://clerk.com | Propriétaire | n/a | @clerk/nextjs 3,7 M/sem. | TS | Service SaaS | **Écarté pour le RGPD** : les données sont hébergées aux **États-Unis**, **sans choix de région**. Les transferts reposent sur le Data Privacy Framework UE–États-Unis. |

**Recommandation (brique 2)**
- **Choix :** Better Auth, avec les plugins `organization` et `magicLink` et l'adaptateur Prisma. Montez-le côté Fastify ou côté Next.js, en un seul endroit.
- **Alternative :** Supabase Auth hébergé en région Paris (eu-west-3), si vous préférez ne pas gérer vous-même les sessions et les e-mails d'authentification.
- **Lien mission partenaire :** il ne relève pas de l'authentification. Utilisez une table `MissionLink(tokenHash, missionId, expiresAt, usedAt)`, avec un jeton généré par `crypto.randomBytes`, comparé haché et invalidé à la première utilisation.

---

### 3. SMS, e-mails et notifications

| Candidat | Lien | Licence | Dernier commit | Popularité | TS/Node | Mode | Verdict |
|---|---|---|---|---|---|---|---|
| **Brevo SDK** (`@getbrevo/brevo`) | https://github.com/getbrevo/brevo-node | **Non vérifiable avec certitude.** Le README affiche un badge « MIT », mais je n'ai pas trouvé de fichier LICENSE à la racine (l'API GitHub renvoie `license: null`), et le champ licence est absent sur npm. | 2026-10-16 (v6 actuelle, v3 en mode legacy) | 123 ★ ; 462 k/sem. | TS, types inclus | Bibliothèque à installer et service SaaS | **Retenu (option UE).** Société française. Elle annonce un hébergement OVHcloud en France et en Allemagne et Google Cloud en Belgique. Sa politique de confidentialité admet toutefois des transferts hors UE encadrés : demandez le DPA et la liste des sous-traitants. **Un seul fournisseur et un seul SDK** couvrent l'e-mail transactionnel et le SMS (modèle `SendTransacSms`). |
| **twilio-node** | https://github.com/twilio/twilio-node | MIT | 2026-11-06 | 1 545 ★ ; twilio 9,4 M/sem. | TS, types inclus | Bibliothèque à installer et service SaaS (US) | **Alternative**, et même le **meilleur choix si la téléphonie IA tourne déjà sur Twilio** (un fournisseur de moins). Les options de région ou de résidence UE pour les SMS n'ont **pas été vérifiées**. |
| SDK OVHcloud (`ovh`) | https://github.com/ovh/node-ovh | Type MIT, avec une clause interdisant d'utiliser la marque OVH (LICENSE lu, © 2014-2025 OVH SAS). GitHub indique « NOASSERTION ». | Push du dépôt le 2026-06-01, mais **dernière version npm 2.0.3 du 2019-11-05** | 148 ★ ; 18,6 k/sem. | JS, **pas de types TS déclarés** | Bibliothèque à installer | Écarté par défaut : le paquet est figé depuis 2019 et n'a pas de types TypeScript. Le guide OVH SMS Node.js date de 2020. À garder seulement si vous voulez la souveraineté maximale (opérateur français). |
| **React Email** | https://github.com/resend/react-email | MIT | 2026-11-06 | 19 916 ★ ; @react-email/components 11,9 M/sem. | TS, composants React | Bibliothèque à installer | **Retenu pour écrire les gabarits** (le HTML généré est envoyé ensuite par Brevo, Nodemailer ou Resend). |
| **Nodemailer** | https://github.com/nodemailer/nodemailer | MIT (LICENSE lu, © 2011-2023 Andris Reinman). GitHub indique « NOASSERTION ». | 2026-11-04 | 17 707 ★ ; 36,5 M/sem. | JS, types via @types | Bibliothèque à installer | **Alternative** : envoi SMTP générique (par exemple le SMTP Brevo ou un fournisseur UE), ce qui évite d'être lié à un fournisseur. |
| Resend (SDK `resend`) | https://github.com/resend/resend-node | MIT (SDK) | 2026-11-06 | 975 ★ ; 18,0 M/sem. | TS | Service SaaS | Moins adapté au RGPD : la région d'envoi **eu-west-1 (Irlande)** ne concerne que le routage. **Les données du compte restent aux États-Unis** (doc Resend). |
| Novu | https://github.com/novuhq/novu | **Open core** : `LICENSE-MIT` pour le cœur, `LICENSE-ENTERPRISE` et `EE-PACKAGES-LICENSE` pour le dossier `enterprise/` (commercial). L'API GitHub indique « Other ». | 2026-11-06 | 40 294 ★ ; @novu/node 58 k/sem. | TS | Service SaaS ou auto-hébergé | **Écarté** : surdimensionné. L'auto-hébergement demande **MongoDB et deux clusters Redis**, et l'édition communautaire est limitée (pas de SSO ni de RBAC, suivi d'activité réduit). |
| Knock | https://knock.app | Propriétaire | n/a | n/a | SDK TS | Service SaaS | Écarté : un fournisseur de plus, inutile au démarrage (détails non vérifiés). |

**Recommandation (brique 3)**
- **Choix :** le SDK Brevo pour les SMS et les e-mails transactionnels, avec React Email pour les gabarits. Ajoutez une simple table `Notification` dans PostgreSQL (statut, canal, tentatives) au lieu d'une infrastructure de notifications.
- **Alternative :** twilio-node pour les SMS si la voix est sur Twilio, et Nodemailer (SMTP d'un fournisseur UE) pour l'e-mail.
- **Avant la production :** faites vérifier la licence du SDK Brevo (ou n'appelez que son API REST avec `fetch`, ce qui supprime la question).

---

### 4. Schémas de base de données : rendez-vous et interventions

| Candidat | Lien | Licence | Dernier commit | Popularité | TS/Node | Mode | Verdict |
|---|---|---|---|---|---|---|---|
| **Cal.diy** (ancien dépôt public de Cal.com) | https://github.com/calcom/cal.diy (l'URL `calcom/cal.com` y redirige) | **MIT** (LICENSE lu : « Copyright (c) 2020-present Cal.com, Inc. »). **Changement important :** en avril 2026, Cal.com a rendu son code de production privé et republié la version communautaire sous MIT (auparavant AGPL-3.0). Les fonctionnalités EE (Teams, Organizations, Workflows, SSO…) en ont été retirées. | 2026-11-03 | 49 751 ★ | TS, **Prisma** (`packages/prisma/schema.prisma`) | Simple inspiration (copie juridiquement possible sous MIT, mais schéma trop gros) | **Retenu comme inspiration n°1.** Ne reprenez **que** la version MIT actuelle, jamais une ancienne version AGPL ni un fork antérieur à avril 2026. Le README déconseille Cal.diy en production : cela concerne l'application, pas l'inspiration de schéma. |
| Easy!Appointments | https://github.com/alextselegidis/easyappointments | **GPL-3.0** | 2026-11-02 | 4 482 ★ | PHP (aucune réutilisation de code) | Simple inspiration | Inspiration seulement : modèle simple prestataire / service / client / rendez-vous, plus proche d'un artisan solo. **Ne copiez aucun code ni SQL.** |
| **Contrainte PostgreSQL `EXCLUDE USING gist` + `tstzrange`** | https://www.postgresql.org/docs/current/rangetypes.html (doc PG 18) ; https://github.com/prisma/prisma/issues/17514 | Documentation PostgreSQL (licence PostgreSQL, permissive) | n/a | n/a | SQL dans une migration Prisma | Code à adapter (motif officiel) | **Retenu** pour garantir en base qu'il n'y a **pas deux interventions qui se chevauchent pour le même artisan**. Prisma ne gère pas `EXCLUDE` dans son schéma (issue #17514). Écrivez-la en SQL brut dans une migration (`prisma migrate dev --create-only`, puis édition du SQL ; méthode non confirmée par une doc Prisma consultée). |

**Ce qu'on peut reprendre de Cal.diy (inspiration) :**
- `Booking` : `uid` unique public, `startTime`/`endTime`, `status` (enum `ACCEPTED | PENDING | CANCELLED | REJECTED | AWAITING_HOST`), `cancellationReason`, `rejectionReason`, `fromReschedule` (traçabilité des reports), `responses` et `metadata` en `Json`, `idempotencyKey` (utile si l'IA téléphonique relance une requête).
- `Attendee` : `name`, `email`, `phoneNumber`, `timeZone`, `locale`. Pour vous, c'est le client final appelant.
- `Schedule` et `Availability` : une plage horaire hebdomadaire `days Int[]` + `startTime`/`endTime`, plus des exceptions datées (`date`). C'est le bon modèle pour les « horaires d'ouverture et congés de l'artisan ».
- `EventType` : `length`, `minimumBookingNotice`, `beforeEventBuffer`/`afterEventBuffer`, ce qui sert pour le temps de trajet. Pour vous, cela devient « type d'intervention » (dépannage, devis, chantier).
- **À ne pas reprendre :** la gestion des sièges, du round-robin et des calendriers externes. Trop complexe pour un MVP.

**Schéma minimal suggéré (votre code, inspiré des modèles ci-dessus) :** `Organization` (l'entreprise artisane, gérée par Better Auth), `Member`, `Customer` (appelant), `Call` (appel IA : transcription, résumé), `Intervention` (`status`, `startsAt`, `endsAt`, `addressId`, `assigneeId`), `Availability` / `TimeOff`, `Partner` + `MissionLink` (jeton haché à usage unique), `Notification`, `Address` (avec `banId`, `citycode` INSEE, lat/lon).

```sql
-- migration SQL brute (motif tiré de la doc PostgreSQL)
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Intervention"
  ADD CONSTRAINT intervention_no_overlap
  EXCLUDE USING gist ("assigneeId" WITH =, tstzrange("startsAt","endsAt",'[)') WITH &&)
  WHERE (status <> 'CANCELLED');
```

**Schémas « field service » open source :** aucun schéma TS/Prisma maintenu et sous licence permissive n'a été identifié dans le temps imparti. Ce point n'a pas été vérifié de façon exhaustive.

**Recommandation (brique 4)**
- **Choix :** votre propre schéma Prisma minimal, inspiré de Cal.diy (MIT), plus la contrainte `EXCLUDE` en SQL brut.
- **Alternative :** Easy!Appointments comme modèle conceptuel plus simple (GPL, donc lecture seule).

---

### 5. Briques complémentaires

| Candidat | Lien | Licence | Dernier commit | Popularité | Mode | Verdict |
|---|---|---|---|---|---|---|
| **Zod** | https://github.com/colinhacks/zod | MIT | 2026-11-06 | 44 272 ★ ; 453 M/sem. (chiffre de l'API npm) | Bibliothèque à installer | **Retenu.** Validation partagée entre Fastify (via `fastify-type-provider-zod`, non vérifié ici), les formulaires Next.js et les sorties structurées de l'IA. |
| **Géocodage Géoplateforme IGN** (ex-API Adresse BAN) | https://data.geopf.fr/geocodage/search ; doc : https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/ | Service public. Le site est sous Etalab-2.0, mais la licence exacte des données n'est pas précisée sur la page consultée. | n/a | **50 requêtes/s par IP**, sans clé pour les appels unitaires | Service (API HTTP gratuite) | **Retenu.** L'API Adresse a été **transférée de la DINUM à l'IGN**. Le domaine `api-adresse.data.gouv.fr` redirige depuis fin juin 2025 et était annoncé **décommissionné fin janvier 2026**. Le 2026-11-06, l'ancienne URL répondait encore (test d'une requête), mais **codez directement sur `data.geopf.fr/geocodage`**. Le format de réponse est le même (GeoJSON, `label`, `score`, `banId`). |
| **API Découpage administratif** | https://geo.api.gouv.fr/decoupage-administratif/communes (code : https://github.com/datagouv/api-geo) | Dépôt MIT | Dépôt : 2026-03-30 | 54 ★ | Service (API HTTP gratuite) | **Retenu** pour les zones d'intervention : `/communes?codePostal=`, `?nom=&boost=population`, `?lat=&lon=`, code INSEE et département. Le service a répondu correctement le 2026-11-06. Je n'ai trouvé aucune mention de dépréciation. Limite de débit non documentée sur les pages consultées. |

---

### Synthèse : peu de briques

| Brique | Choix | Alternative |
|---|---|---|
| UI dashboard | shadcn/ui + TanStack Table | Mantine |
| Calendrier | FullCalendar Standard (MIT, sans plugins premium) | react-big-calendar |
| Auth | Better Auth (organization + magic link + Prisma) | Supabase Auth, région Paris |
| SMS + e-mail | Brevo (SDK ou REST) + React Email | twilio-node (si voix Twilio) + Nodemailer |
| Schéma RDV | Schéma maison inspiré de Cal.diy (MIT) + `EXCLUDE tstzrange` | Easy!Appointments (inspiration GPL) |
| Validation et géo | Zod ; Géoplateforme `data.geopf.fr/geocodage` ; geo.api.gouv.fr | n/a |

**À écarter explicitement :** Clerk (données aux États-Unis), Lucia (déprécié), Tremor (inactif depuis plus de 12 mois), plugins premium de FullCalendar, Schedule-X (glisser-déposer payant), Novu (open core et MongoDB/Redis), Resend pour des données strictement UE, et toute ancienne version AGPL de Cal.com.

### Points non vérifiés ou incertains

1. **Licence du SDK Brevo :** badge MIT dans le README, mais pas de fichier LICENSE trouvé et pas de champ licence sur npm.
2. **Résidence UE des SMS Twilio** : non vérifiée. **Localisation exacte des flux SMS Brevo** : non vérifiée.
3. **Licence et périmètre exact des éditions Enterprise** de Refine et react-admin : non lus.
4. **Knock :** ni tarifs ni hébergement vérifiés.
5. **`pushed_at`** (API GitHub) sert d'approximation du dernier commit. Les historiques de commits n'ont pas été ouverts un par un.
6. **Chiffres npm** relevés tels quels sur l'API officielle. Certains (Zod 453 M, Better Auth 18,7 M) sont très élevés, probablement à cause des CI et des dépendances transitives.
7. **Statut officiel actuel de `api-adresse.data.gouv.fr`** : il est annoncé arrêté en janvier 2026 mais répondait encore le 2026-11-06, probablement par redirection ou proxy. Non confirmé auprès de l'IGN.
8. **Méthode Prisma pour `EXCLUDE`** (migration `--create-only` éditée) : pratique courante, non confirmée sur une page de doc Prisma.
9. **Better Auth chez Vercel :** l'annonce ne mentionne pas la licence. Le fichier LICENSE vérifié reste MIT au 2026-11-06.
10. **Schémas « field service » open source permissifs** : aucun candidat solide trouvé.

### Sources (consultées le 2026-11-06)

- API GitHub (licence, étoiles, `pushed_at`) : `https://api.github.com/repos/{shadcn-ui/ui, mantinedev/mantine, refinedev/refine, marmelab/react-admin, tremorlabs/tremor, tremorlabs/tremor-npm, Kiranism/next-shadcn-dashboard-starter, TanStack/table, fullcalendar/fullcalendar, jquense/react-big-calendar, schedule-x/schedule-x, better-auth/better-auth, nextauthjs/next-auth, lucia-auth/lucia, supabase/auth, twilio/twilio-node, getbrevo/brevo-node, ovh/node-ovh, resend/resend-node, resend/react-email, nodemailer/nodemailer, novuhq/novu, calcom/cal.com, alextselegidis/easyappointments, colinhacks/zod, datagouv/api-geo}`
- API npm (semaine du 2026-10-30 au 2026-11-05) : https://api.npmjs.org/downloads/point/last-week/ ; registre : https://registry.npmjs.org/ovh, https://registry.npmjs.org/@getbrevo/brevo/latest
- Licence Better Auth : https://raw.githubusercontent.com/better-auth/better-auth/main/LICENSE.md
- Plugin organization de Better Auth : https://www.better-auth.com/docs/plugins/organization
- Intégration Fastify de Better Auth : https://www.better-auth.com/docs/integrations/fastify
- Reprise d'Auth.js par Better Auth : https://www.better-auth.com/blog/authjs-joins-better-auth ; https://github.com/nextauthjs/next-auth/discussions/13252
- Better Auth rejoint Vercel (2026-07-07) : https://better-auth.com/blog/better-auth-joins-vercel
- Dépréciation de Lucia : https://github.com/lucia-auth/lucia ; https://dev.to/gaundergod/lucia-auth-is-getting-deprected-4g7
- Clerk (hébergement US, pas de résidence UE) : https://clerk.com/security ; https://clerk.com/legal/dpa
- Régions Supabase : https://supabase.com/docs/guides/platform/regions
- Tarifs et plugins premium de FullCalendar : https://fullcalendar.io/pricing
- Schedule-X v4 (fonctions Premium) : https://schedule-x.dev/blog/schedule-x-v4
- Rachat de Tremor par Vercel : https://tremor.so/ ; https://vercel.com/blog
- Licence Novu (open core) : https://github.com/novuhq/novu
- Auto-hébergement Novu : https://docs.novu.co/community/self-hosting-novu/overview
- Régions Resend : https://www.resend.com/docs/dashboard/domains/regions.md
- Hébergement Brevo : https://www.brevo.com/fr/securite/ ; https://www.brevo.com/fr/legal/privacypolicy/
- README du SDK Brevo : https://github.com/getbrevo/brevo-node
- Guide SMS OVHcloud en Node.js : https://docs.ovhcloud.com/en/guides/web-cloud/messaging/sms/send-sms-api-nodejs
- Licence OVH : https://raw.githubusercontent.com/ovh/node-ovh/master/LICENSE
- Licence Nodemailer : https://raw.githubusercontent.com/nodemailer/nodemailer/master/LICENSE
- Cal.diy (licence et README) : https://github.com/calcom/cal.com (redirige vers cal.diy) ; https://raw.githubusercontent.com/calcom/cal.com/main/LICENSE
- Annonce Cal.diy : https://cal.com/blog/cal-diy-open-source-to-closed-source ; https://alternativeto.net/news/2026/4/cal-com-is-going-closed-source-with-a-major-shift-in-its-license-strategy/
- Schéma Prisma de Cal.diy : https://raw.githubusercontent.com/calcom/cal.diy/main/packages/prisma/schema.prisma
- Types range PostgreSQL (EXCLUDE) : https://www.postgresql.org/docs/current/rangetypes.html
- Prisma et exclusion constraints : https://github.com/prisma/prisma/issues/17514
- Transfert de l'API Adresse à l'IGN : https://www.data.gouv.fr/fr/posts/lapi-adresse-de-la-base-adresse-nationale-est-transferee-a-lign-10/
- Doc géocodage Géoplateforme : https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/
- Document CNIG sur le décommissionnement de l'API Adresse : https://cnig.gouv.fr/IMG/pdf/cnig_gt_assurances_19062026.pdf
- Tests de réponse : https://data.geopf.fr/geocodage/search?q=8+bd+du+port ; https://api-adresse.data.gouv.fr/search/?q=8+bd+du+port ; https://geo.api.gouv.fr/communes?codePostal=69001
- API Découpage administratif : https://geo.api.gouv.fr/decoupage-administratif/communes
