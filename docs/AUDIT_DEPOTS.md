# Audit des dépôts GitHub

> Audit réalisé le **2026-11-06**, en lecture seule (dépôts clonés dans `research/`, qui n'est pas versionné ; aucun script, aucune installation, aucun build). LunarAI-Plumbing n'a **pas** été cloné : seule sa page publique a été consultée.
> Les rapports détaillés de chaque dépôt (licence, dépendances, architecture, sources) sont en annexe.

## 1. Synthèse

| Dépôt | Licence réelle | Stack | Maturité | Verdict global |
|---|---|---|---|---|
| **DeskRoute** | **AGPL-3.0** (fichier LICENSE officiel, cohérent avec le README) | TypeScript, Hono, LiveKit Agents, PostgreSQL + Drizzle, Clerk, React 19 | 97 commits, 1 auteur, dernier commit le 2026-09-18 ; ~229 tests Vitest, sans CI ; produit en anglais ciblé US | **S'INSPIRER** (aucune copie de code) |
| **OpenFieldService** | **MIT** (© 2026 Clawnify), mais il dépend de paquets `@clawnify/*` **sans licence** (tous droits réservés) | Cloudflare Workers + D1 (SQLite), Hono, Preact, Vite (≠ ce qu'annonce le README) | 29 commits, 1 auteur, dernier commit le 2026-10-20 ; 18 tests ; aucune authentification (issue critique ouverte) | **S'INSPIRER** du modèle de données seulement |
| **polyglot-booking-agent** | **MIT** (© 2026 Etienne Tovimafa) | **Python**, CalDAV, Telegram | 38 commits en 2 jours (juillet 2026), 1 auteur, inactif depuis ; 73 tests, doc excellente ; aiohttp probablement vulnérable | **S'INSPIRER** des règles de conception |
| **LunarAI-Plumbing** | Privé, non redistribuable, sans licence | — (code non consulté) | Page redirigée vers un dépôt renommé | **IGNORER** le code ; référence fonctionnelle uniquement |

**Conclusion : on ne reprend aucune ligne de code de ces quatre dépôts.** Aucun ne couvre ce qui fait notre différence (dispatch entre partenaires, commissions, multi-entreprise, français). Leur code est soit sous AGPL, soit lié à une plateforme propriétaire, soit en Python, soit inaccessible. En revanche, plusieurs **idées de conception** sont précieuses et sont reprises dans nos documents (réécrites par nous).

## 2. L'AGPL-3.0 de DeskRoute, concrètement

- L'AGPL est une licence *copyleft* : toute œuvre dérivée (code copié, même modifié ou traduit) doit être distribuée sous AGPL.
- Son **article 13** (« Remote Network Interaction ») étend cette obligation aux **services en ligne** : si l'on modifie un programme AGPL et que des utilisateurs interagissent avec lui à distance (notre dashboard, notre API, notre agent), on doit leur **offrir le code source complet correspondant**, y compris nos propres modifications et le code qui forme avec lui une seule œuvre.
- Pour nous : copier ne serait-ce qu'un module de DeskRoute dans notre backend nous obligerait à **publier tout le backend sous AGPL**. C'est incompatible avec un SaaS fermé.
- **Ce qui reste permis** : lire le code pour comprendre l'architecture, reprendre les **idées** (non protégées par le droit d'auteur) et les réécrire à notre manière, sans copier l'expression (structure détaillée, noms, commentaires, morceaux de code).
- **Zone grise** : faire tourner DeskRoute tel quel comme un service séparé appelé par API. Le périmètre de « l'œuvre » est alors discuté. ⚖️ **Avis juriste** si cette option était envisagée (elle ne l'est pas).
- Autre voie possible : demander à l'auteur une licence commerciale. Inutile ici, vu le peu de code qui nous servirait.

Règle de travail associée (voir [CLAUDE.md](../CLAUDE.md)) : on n'ouvre pas `research/DeskRoute` pendant qu'on écrit le module équivalent, pour éviter toute copie involontaire.

## 3. Idées retenues (à réécrire par nous)

| Idée | Origine | Où elle est reprise |
|---|---|---|
| Le LLM ne peut réserver **qu'un créneau proposé par le backend** (jeton) | polyglot-booking-agent, DeskRoute | [API.md](API.md) (`jeton_creneau`), [ARCHITECTURE.md](ARCHITECTURE.md) §5 |
| Qualification obligatoire **avant** toute recherche de disponibilité | polyglot-booking-agent | [FLUX_APPEL.md](FLUX_APPEL.md) |
| Relecture de l'agenda **juste avant** l'écriture + protection en base contre la double réservation | polyglot, DeskRoute | [MODELE_DONNEES.md](MODELE_DONNEES.md) §3 (EXCLUDE) |
| Dates résolues par le **backend** (jamais « demain » interprété par le LLM, fuseau explicite) | polyglot (bug de fuseau observé chez lui) | [API.md](API.md), [TESTS.md](TESTS.md) |
| Harnais d'évaluation des conversations | polyglot (`evals/`), LiveKit frontdesk | [TESTS.md](TESTS.md) §1 |
| Annonce IA dès l'accueil | DeskRoute | [FLUX_APPEL.md](FLUX_APPEL.md) §3.1 |
| Escalade vers un humain / base de connaissances quand l'agent ne sait pas | DeskRoute | Prise de message ([FLUX_APPEL.md](FLUX_APPEL.md) §8) |
| Fiche « site » : adresse figée, consignes d'accès, parc d'équipements (chaudière, chauffe-eau) | OpenFieldService (`schema.sql`) | Évolution possible de `clients` (Phase 4+) |
| Historique des changements de statut tracé par des triggers ; numérotation atomique des missions | OpenFieldService | `mission_evenements` ([MODELE_DONNEES.md](MODELE_DONNEES.md)) |
| Types d'appels de plomberie : tri en 3 niveaux d'urgence, transfert d'astreinte, SMS d'alerte | LunarAI (description publique) | [FLUX_APPEL.md](FLUX_APPEL.md) §4 |

## 4. Erreurs à ne pas reproduire (observées)

- **La voix accède directement à la base de données** (DeskRoute) : contraire à notre principe « le backend décide ».
- **Endpoints sans authentification** (OpenFieldService, LunarAI d'après sa description).
- **`datetime.now()` du serveur** sans fuseau (polyglot) → créneaux décalés.
- **Recherche de réservations à partir d'un numéro dicté** (polyglot) : risque RGPD de divulgation à un tiers. Chez nous, `chercher_rdv_client` utilise **le numéro appelant**, pas un numéro dicté.
- Statuts en chaînes libres sans machine à états (OpenFieldService).
- Dépendances non mises à jour (Hono, Vite, aiohttp avec des failles publiées).

## 5. Verdicts par brique

| Brique | DeskRoute | OpenFieldService | polyglot-booking-agent | LunarAI |
|---|---|---|---|---|
| Agent vocal / worker voix | IGNORER (LiveKit auto-hébergé, US) | — | IGNORER (Python) | IGNORER |
| Téléphonie | IGNORER (numéros US) | — | — | IGNORER |
| Calcul de créneaux | S'INSPIRER | — | S'INSPIRER | — |
| Anti double réservation | S'INSPIRER | — | S'INSPIRER (sans verrou chez lui) | — |
| Contrat des outils de réservation | S'INSPIRER | — | S'INSPIRER | — |
| Modèle de données | S'INSPIRER | S'INSPIRER (jobs, sites, équipements) | — | — |
| Dispatch / partenaires | absent | absent (choix manuel du technicien) | absent | — |
| Commissions | absent | absent | absent | — |
| Dashboard | IGNORER (Clerk, React, en anglais) | IGNORER (Preact, Workers) | — | — |
| Authentification | IGNORER (Clerk) | absente | — | — |
| Tests / évaluations | S'INSPIRER | — | S'INSPIRER (`evals/`) | — |
| Scénarios métier plomberie | — | — | — | S'INSPIRER (fonctionnel) |

Décisions formalisées dans les ADR [0006](decisions/0006-depot-deskroute.md), [0007](decisions/0007-depot-openfieldservice.md), [0008](decisions/0008-depot-polyglot-booking-agent.md) et [0009](decisions/0009-depot-lunarai-plumbing.md). Les briques open source **installables** (bibliothèques) sont traitées à part dans [BRIQUES_OPEN_SOURCE.md](BRIQUES_OPEN_SOURCE.md).

---

# Annexes — rapports détaillés


## Audit du dépôt DeskRoute pour un SaaS fermé de secrétariat téléphonique IA pour artisans

- **Dépôt audité** : https://github.com/PrabhatMattoo/DeskRoute (clone local `C:\dev\automatisation-artisant\research\DeskRoute`, superficiel, 50 commits, HEAD `fb707d1`, branche `main`)
- **Date d'audit et de consultation des sources** : 2026-11-06
- **Méthode** : lecture seule. J'ai lu les fichiers, lancé `git log` et `git shortlog`, et consulté la page GitHub, l'API publique GitHub et les bases d'advisories. Je n'ai exécuté aucun script, aucune installation et aucun build.
- **Avertissement** : cette analyse n'est pas un avis juridique. Les points de licence marqués « zone grise » doivent être validés par un avocat spécialisé en propriété intellectuelle et logiciels libres.

---

### Synthèse

| Axe | Constat |
|---|---|
| Licence | **AGPL-3.0**. Le fichier `LICENSE` (661 lignes) est le texte officiel de la GNU AGPL v3 (19 novembre 2007). Le README et l'API GitHub (`spdx_id: AGPL-3.0`) le confirment. Le README ajoute « © 2026 Prabhat Mattoo ». Il n'y a ni en-tête SPDX par fichier, ni champ `license` dans les `package.json` : tous les paquets sont `private: true`. |
| Stack | TypeScript en monorepo pnpm. API Hono 4.12.23, worker vocal LiveKit Agents 1.6.4, PostgreSQL 17 + Drizzle 0.45.2, Clerk (authentification et jeton OAuth Google), Google Calendar en REST, React 19 + Vite (rolldown-vite 7.1.14) pour le dashboard. |
| Maturité | Projet jeune (créé le 2025-11-02), **97 commits**, **un seul auteur réel**, 11 étoiles, 7 forks, 0 issue, aucune release. Dernier commit le **2026-09-18**, soit environ 7 semaines sans activité. Environ 230 cas de test Vitest, aucune CI, aucune mesure de couverture. La qualité du code et de la documentation est bonne. |
| Adéquation | Le produit est ciblé US : numéros US, anglais en dur, divulgation IA selon les lois californiennes. Il n'a ni dispatch vers des partenaires, ni commissions. Les agents LLM ne passent pas par le backend : le worker vocal accède directement à la base et à Google Calendar, ce qui contredit notre principe « le backend est le seul centre de décision ». |
| **Verdict global** | **Ne réutiliser aucune ligne de code** (AGPL incompatible avec un SaaS fermé). **S'inspirer** de plusieurs bonnes idées documentées : contrainte d'exclusion PostgreSQL anti double-réservation, bloc « padding » préparation/nettoyage, créneaux opaques `slotId`, génération de créneaux en fuseau horaire sans librairie, boucle escalade → base de connaissances, garde « un tour parle OU appelle un outil ». |

---

### 1. Licence

#### 1.1 Constat factuel

| Source | Contenu |
|---|---|
| `LICENSE` (racine) | Texte intégral de la **GNU Affero General Public License v3**, « Version 3, 19 November 2007 », 661 lignes. Rien n'indique « or later », mais c'est le texte FSF standard, qui renvoie aux versions ultérieures uniquement si l'auteur le précise. Ce point est sans incidence pour nous. |
| `README.md`, section « License » | « AGPL-3.0 (lien vers LICENSE) © 2026 Prabhat Mattoo ». Le README explique en outre que, si l'on exploite une version modifiée comme service réseau, l'article 13 impose d'en rendre la source accessible. Il précise que le lien « Source » du pied de barre latérale du dashboard sert à cela. |
| `ARCHITECTURE.md`, section « Licence obligations » | Confirme l'AGPL-3.0 et l'existence du lien « Source » dans `apps/web/src/layout/AppLayout.tsx` (l. 158-165), qu'un fork doit faire pointer vers lui-même. |
| `package.json` (racine et paquets) | **Aucun champ `license`**. Tous les paquets sont `"private": true`. |
| En-têtes de fichiers | **Aucun** en-tête SPDX ni copyright dans les sources. Le seul fichier hors `LICENSE` qui mentionne la licence est `AppLayout.tsx`, via le lien vers la source. |
| GitHub (API) | `license.spdx_id = "AGPL-3.0"`. |

**Conclusion** : le README annonce une licence conforme au fichier réel. L'ensemble du code (backend, worker vocal, dashboard, schéma SQL, prompts, et a priori la documentation versionnée) est sous **AGPL-3.0**. Les titulaires de droits identifiés se résument à une personne, Prabhat Mattoo, sous deux identités git (« PrabhatMattoo » et « Flux690 ») partageant la même adresse e-mail. C'est utile pour une éventuelle licence commerciale : un seul interlocuteur pourrait la consentir.

#### 1.2 Article 13 de l'AGPL (« Remote Network Interaction »)

En substance, l'article 13 prévoit ceci : **si vous modifiez le Programme**, votre version modifiée doit offrir de façon visible à **tous les utilisateurs qui interagissent avec elle à distance via un réseau informatique** la possibilité de recevoir le **« Corresponding Source » de votre version**, gratuitement, par un moyen standard de copie de logiciel (téléchargement depuis un serveur réseau, par exemple).

Le mécanisme diffère de la GPL. Sous GPL, les obligations ne naissent qu'en cas de **distribution** (« conveying ») d'une copie, et un SaaS ne distribue rien : c'est la « faille ASP ». L'AGPL comble cette faille. **La simple mise à disposition d'un service en ligne fondé sur une version modifiée suffit à déclencher l'obligation**, sans aucune distribution de binaire.

Points clés pour nous :

1. **Qui sont les « utilisateurs distants » ?** Les artisans qui utilisent notre dashboard web sont, sans ambiguïté, des utilisateurs interagissant via un réseau. Les appelants qui joignent l'IA par téléphone (RTC puis SIP/WebRTC) le sont probablement aussi. Le point se discute, mais il faut le tenir pour acquis par prudence.
2. **Qu'est-ce que le « Corresponding Source » ?** C'est l'intégralité du code source nécessaire pour générer, installer, exécuter et modifier l'œuvre : scripts de build, schémas SQL, et tous les modules qui forment avec le code AGPL une même œuvre. Les bibliothèques système et les composants généralement disponibles en sont exclus (article 1).
3. **Effet copyleft sur l'œuvre dérivée.** L'article 5(c) impose de licencier **l'œuvre entière** (« the work as a whole ») sous AGPL. Si nous copions un module DeskRoute, même modifié, renommé ou traduit, dans notre backend, ce backend devient une œuvre dérivée. Nous devrions alors **publier sous AGPL le code source complet de ce backend**, nos briques propriétaires comprises (dispatch, commissions, logique métier), à destination de tous nos utilisateurs. Ils pourraient ensuite le redistribuer librement, concurrents compris. Cette conséquence est **incompatible avec notre modèle de code fermé**.
4. **« Tout ou partie »** : l'AGPL s'applique à toute copie d'une partie protégeable. Un fichier, une fonction non triviale ou un prompt système recopié suffit. Réécrire le code « en changeant les noms de variables » ou le traduire dans un autre langage reste de la copie de l'expression : l'œuvre dérivée subsiste.
5. **Usage interne sans modification ni service à des tiers** : faire tourner DeskRoute en interne, sans le modifier et sans l'exposer à des tiers, ne déclenche rien. Ce n'est pas notre cas d'usage.

#### 1.3 Simple inspiration : idées et architecture contre copie de l'expression

- Le droit d'auteur protège **la forme d'expression** d'un logiciel (code source, code objet, et dans une certaine mesure la structure détaillée ou les textes originaux comme les prompts et la documentation). Il **ne protège pas les idées, les principes, les algorithmes, les fonctionnalités, les formats de données ni les langages de programmation**.
  - Directive 2009/24/CE, article 1§2 : « les idées et principes qui sont à la base de quelque élément que ce soit d'un programme d'ordinateur, y compris ceux qui sont à la base de ses interfaces, ne sont pas protégés par le droit d'auteur ».
  - CJUE, 2 mai 2012, *SAS Institute* (C-406/10) : ni la fonctionnalité d'un programme, ni le langage de programmation, ni le format des fichiers de données ne constituent une forme d'expression protégée.
  - En droit français : CPI art. L.112-2 13° et L.122-6-1, et le principe constant selon lequel les idées sont « de libre parcours ».
- **Conséquence pratique** : nous pouvons **lire** `ARCHITECTURE.md` et le code, **retenir les principes** (contrainte d'exclusion `tstzrange` contre la double réservation, bloc préparation/nettoyage, créneaux opaques, ordre « insertion puis lecture » pour éviter une course) et **les réimplémenter avec notre propre expression**.
- **Bonnes pratiques pour rester du bon côté** :
  - Écrire nos spécifications dans nos propres mots, à partir de notre besoin (artisans FR, dispatch), sans copier-coller.
  - Ne pas développer avec le code DeskRoute ouvert à côté de l'éditeur. Idéalement, faire du « clean room » léger : une personne lit et rédige une note fonctionnelle, une autre code.
  - **Ne copier ni les prompts système ni les descriptions d'outils** (`apps/voice/src/receptionist/prompt.ts`, `tools.ts`). Ce sont des textes originaux, donc de l'expression protégée. Les nôtres seront de toute façon en français.
  - Ne pas reprendre les noms, la structure de fichiers ni les commentaires à l'identique.
  - Tracer nos décisions de conception (dates, auteurs) pour pouvoir démontrer une création indépendante.

#### 1.4 Service séparé communiquant par API : zone grise

- On pourrait déployer DeskRoute (ou un fork) comme **service séparé**, publié sous AGPL avec ses sources, et le faire dialoguer avec notre backend propriétaire via HTTP, webhooks ou base partagée. La FSF considère généralement que des programmes communiquant par des mécanismes de communication inter-processus « à distance » (sockets, HTTP, ligne de commande) sont des **programmes distincts**, sauf si les échanges sont si intimes (structures de données internes complexes partagées) qu'ils forment de fait un seul programme. Voir la FAQ GPL, « MereAggregation ».
- **Pourquoi c'est une zone grise** :
  - Il n'existe pas de jurisprudence française ou européenne claire.
  - La frontière « intime ou non » est floue, d'autant plus avec une base PostgreSQL partagée et un schéma conçu pour DeskRoute.
  - Le fork AGPL resterait de toute façon public : nos modifications (francisation, adaptation artisans) seraient visibles par les concurrents.
- **À faire valider par un juriste** si cette option était envisagée. Je ne la recommande pas : le code utile est petit (quelques centaines de lignes de logique métier) et facile à réécrire.

#### 1.5 Autre option : licence commerciale

L'auteur étant **seul titulaire des droits** d'après l'historique (une personne, deux identités git, même e-mail), il pourrait nous accorder une **licence propriétaire séparée** (double licence). Avant toute négociation, il faudrait vérifier la chaîne des droits : absence de contributions tierces et de code copié d'ailleurs. Vu la faible valeur réutilisable pour notre cas (produit US, pas de dispatch), cela ne me semble **pas rentable**.

#### 1.6 Conclusion pratique pour nous

> **Interdiction de copier du code, des prompts ou des schémas SQL de DeskRoute dans notre base de code fermée.** Lecture autorisée à titre d'inspiration. Réimplémentation des idées avec notre propre expression, en documentant la conception indépendante. Aucun fork AGPL en production. Si quelqu'un de l'équipe a déjà copié un extrait, le supprimer et le réécrire.

---

### 2. Stack et dépendances

#### 2.1 Vue d'ensemble

Monorepo **pnpm** (`pnpm-workspace.yaml`, `pnpm-lock.yaml` lockfileVersion 9.0), Node **>= 22**, ESM, TypeScript `strict: true` (`tsconfig.base.json`). Il n'y a pas d'étape de build pour le backend : le TypeScript est exécuté par `tsx`.

| Couche | Technologie (version exacte du `package.json`, identique dans le lockfile) |
|---|---|
| API HTTP | `hono` **4.12.23**, `@hono/node-server` **2.0.4**, `@hono/zod-validator` **0.9.1** |
| Validation | `zod` **3.25.76** (schémas partagés dans `packages/shared`) |
| BDD | PostgreSQL **17** (`postgres:17-alpine`, `docker-compose.yml`), `drizzle-orm` **0.45.2**, `drizzle-kit` **0.31.10**, `pg` **8.21.0**, extension `btree_gist` |
| Authentification | `@clerk/backend` **3.5.0**, `@clerk/hono` **0.1.33**, `@clerk/react` **6.7.3** (`@clerk/shared` 4.15.0 dans le lockfile) |
| Voix (worker) | `@livekit/agents` **1.6.4**, `@livekit/agents-plugin-openai` **1.6.4**, `@livekit/agents-plugin-silero` **1.6.4** (VAD), `@livekit/noise-cancellation-node` **0.2.0** (Krisp), `@livekit/rtc-node` **0.13.33**, `@livekit/protocol` **1.50.4** |
| STT / LLM / TTS | Via **LiveKit Inference** : STT `assemblyai/universal-3-5-pro` (`language: "en"` en dur), TTS `cartesia/sonic-3.5` avec une voix fixe, LLM configurable (`LLM_PROVIDER=livekit` ou `openrouter` via le plugin OpenAI). Voir `apps/voice/src/session/pipeline.ts`. |
| Téléphonie | **LiveKit Phone Numbers** (numéros US uniquement), API Twirp appelée en `fetch` direct (`packages/core/src/providers/telephony.ts`), `livekit-server-sdk` **2.17.0** |
| Calendrier | **Google Calendar API v3** en REST `fetch` direct, sans SDK (`packages/core/src/providers/calendar.ts`). Le jeton OAuth Google vient de **Clerk** (`getUserOauthAccessToken`, `packages/core/src/providers/googleAuth.ts`). |
| Stockage des enregistrements | Cloudflare R2 via `@aws-sdk/client-s3` **3.1063.0**, `@aws-sdk/s3-request-presigner` **3.1063.0** |
| Frontend | `react` / `react-dom` **19.2.7**, `react-router-dom` **7.17.0**, `@tanstack/react-query` **5.101.0**, `@base-ui/react` **1.5.0**, shadcn **4.10.0**, `tailwindcss` / `@tailwindcss/vite` **4.3.0**, `vite` = `npm:rolldown-vite@7.1.14`, `livekit-client` **2.19.1**, `@livekit/components-react` **2.9.21**, `typescript` **6.0.3** (web) contre **5.9.3** (autres paquets) |
| Outils | `vitest` **4.1.10**, `tsx` **4.22.4**, `prettier` **3.9.6**, `eslint` **9.39.4** (web uniquement), `concurrently` 9.2.1 |

#### 2.2 Dépendances obsolètes ou vulnérables

| Dépendance (version) | Constat | Sources |
|---|---|---|
| **hono 4.12.23** | **Obsolète et concernée par plusieurs advisories publiées après cette version.** (a) **GHSA-h7mg-cq63-vhpq** (Moderate, CVSS 5.3, CWE-863), versions 4.1.4 à 4.13.15, corrigée en **4.13.16** : RegExpRouter (routeur par défaut via SmartRouter) peut **sauter un middleware wildcard**, par exemple sur un chemin contenant un terminateur de ligne encodé. **Pertinent** : DeskRoute protège tout `/api/admin/*` par `.use("*", clerkAuth, requireAgent)` (`apps/api/src/routes.ts`). Je n'ai pas vérifié l'exploitabilité réelle (les handlers lisent `agentId`, qui serait alors indéfini). (b) **GHSA-g6gw-c38x-mqfc / CVE-2026-84364** (< 4.13.5, épuisement mémoire de `parseBody()` en notation pointée) : non exploitable ici, car l'option n'est pas activée et l'API n'utilise pas `parseBody`. (c) **GHSA-w62v-xxxg-mg59 / CVE-2026-59895** (< 4.12.27, XSS via `cx()` de `hono/css`) : non utilisé. (d) D'autres advisories de septembre à novembre 2026 (`serveStatic`, `mount()`, `csrf()`, `validator('form')`) visent des fonctions non utilisées par DeskRoute. | https://github.com/honojs/hono/security/advisories/GHSA-h7mg-cq63-vhpq ; https://github.com/honojs/hono/security/advisories/GHSA-g6gw-c38x-mqfc ; https://osv.dev/vulnerability/GHSA-w62v-xxxg-mg59 ; https://github.com/honojs/hono/security/advisories (consultés le 2026-11-06) |
| **drizzle-orm 0.45.2** | **Version minimale corrigée** pour **CVE-2026-39356 / GHSA-gpj5-g38j-94v9** (injection SQL via `escapeName()` / `sql.identifier()`, CVSS 7.5). Pas vulnérable, mais sans aucune marge. | https://osv.dev/vulnerability/GHSA-gpj5-g38j-94v9 ; https://advisories.gitlab.com/npm/drizzle-orm/CVE-2026-39356/ |
| **rolldown-vite 7.1.14** (alias `vite`) | Paquet expérimental **déprécié** sur npm. Le message de dépréciation invite à migrer vers Vite 8, qui intègre Rolldown, et le dernier tag est 7.3.1. Il dérive de Vite 7.1.x, or **CVE-2026-39364 / GHSA-v2wj-q39q-566r** (contournement de `server.fs.deny` via `?raw`, lecture de `.env`, CVSS 7.5) touche Vite **7.1.0 à < 7.3.2**. Que rolldown-vite 7.1.14 soit couvert est **probable mais non confirmé**. L'impact se limite au serveur de développement. | https://registry.npmjs.org/rolldown-vite ; https://advisories.gitlab.com/npm/vite/CVE-2026-39364/ |
| **react-router-dom / react-router 7.17.0** | **GHSA-h8fp-f39c-q6mh / CVE-2026-53667** (XSS dans le gestionnaire d'erreurs RSC) est signalée par un agrégateur pour les versions 7.11.0 à 7.17.0, corrigée en 7.18.0. Elle ne concerne que le mode RSC, alors que DeskRoute est une SPA déclarative, donc **a priori non applicable**. Une autre advisory (GHSA-qwww-vcr4-c8h2) serait corrigée en 7.18.2 selon une PR communautaire **non confirmée**. Montée de version recommandée. | https://www.sentinelone.com/vulnerability-database/cve-2026-53667/ ; https://github.com/github/advisory-database/pull/8966 ; https://releases.sh/release/rel_m9jqDdOnpZSX5sVNo6UuR-seven-react-router-vulnerabilities-upgrade-to-7-15-1 |
| **@clerk/backend 3.5.0, @clerk/hono 0.1.33** | Hors des plages affectées par **CVE-2026-34076 / GHSA-gjxx-92w9-8v8f** (SSRF du proxy frontend API : backend <= 3.2.2, hono <= 0.1.4) et par **CVE-2026-42349** (contournement d'autorisation, backend <= 3.2.13). **Non vulnérable** d'après ces données. | https://advisories.gitlab.com/npm/@clerk/hono/CVE-2026-34076/ ; https://db.gcve.eu/vuln/cve-2026-42349 |
| **@livekit/agents 1.6.4** | **En retard** : le dernier dist-tag npm est **1.9.5**. Je n'ai pas trouvé de CVE. Licence Apache-2.0 (vérifiée sur les versions anciennes du registre), compatible avec un usage propriétaire. | https://registry.npmjs.org/@livekit/agents |
| pg 8.21.0, zod 3.25.76, @aws-sdk 3.1063.0, livekit-server-sdk 2.17.0 | Aucune advisory trouvée lors de cet audit. zod 3 reste maintenu, mais zod 4 est la ligne actuelle. | Recherche du 2026-11-06 |

**Note** : ces dépendances **ne nous concernent pas directement**, puisque nous ne réutiliserons pas ce code. Elles servent d'indicateur de maintenance : le dépôt est figé depuis le 2026-09-18 et a déjà pris du retard sur Hono et LiveKit Agents.

---

### 3. Maturité

#### 3.1 Historique et activité (vérifiés sur GitHub, le clone étant superficiel)

| Indicateur | Valeur | Source |
|---|---|---|
| Création du dépôt | 2025-11-02 (commit racine `5d9a381`, « Initial commit- Adding codebase to GitHub ») | API GitHub `/repos/.../commits?page=33&per_page=3` |
| Total des commits sur `main` | **97** | Page GitHub |
| Dernier commit | **2026-09-18** (`fb707d1`, « refactor: validate requests with zod-validator and type the dashboard through Hono RPC », v1.0.23). Dernier `pushed_at` : 2026-09-18T14:45Z. | API GitHub `/repos/...` et `/commits` |
| Activité récente | Rafale de développement du 19 août au 18 septembre 2026 (les 50 commits du clone), **puis aucun commit pendant environ 7 semaines** au 2026-11-06 | `git log` local |
| Contributeurs | API : PrabhatMattoo (96), Flux690 (1, anonyme). Localement, les deux identités git partagent **la même adresse e-mail**, donc **un seul développeur réel**. | `/contributors?anon=1`, `git shortlog -sne` |
| Popularité | 11 étoiles, 7 forks, 0 watcher, 0 issue ouverte, 0 PR visible, aucune release | Page et API GitHub |
| Version | 1.0.23 (root `package.json`), incrémentée à chaque commit | `package.json` |
| Traces d'assistant IA | `CLAUDE.md` versionné ; `.claude` et `PLAN.md` ignorés. Le code a vraisemblablement été écrit en grande partie avec un agent de code. | `.gitignore`, `CLAUDE.md` |

#### 3.2 Tests

- **Framework** : Vitest 4.1.10, avec trois projets dans `vitest.config.ts` : `unit` (sans dépendance), `int` (PostgreSQL Docker sur tmpfs) et `live` (vraies clés, exclu de la CI).
- **Volume** : **23 fichiers de test, environ 229 cas** `it`/`test` (comptage grep). Les plus fournis :
  - `packages/core/src/domain/scheduling.test.ts` (44 cas, logique de créneaux)
  - `apps/web/src/tests/design-tokens.test.ts` (39, contrat de couleurs)
  - `apps/voice/src/receptionist/prompt.test.ts` (20)
  - `apps/voice/src/receptionist/tools.test.ts` (17)
  - tests d'intégration repositories : `appointments` (8), `booking-overlap` (6), `escalations` (6), `knowledge` (7), `services` (6), `migrations` (1)
- **Couverture apparente** : bonne sur le domaine (planification, prompt, outils, garde de parole) et sur les repositories. **Faible sur l'API HTTP** : seuls `app.test.ts` (CORS, 6 cas) et `metrics.int.test.ts` existent, sans test des routes admin ni de l'onboarding. **Quasi nulle sur l'UI React** (formatters et tokens uniquement). Il n'y a **aucune configuration de couverture** et **aucune CI** (pas de dossier `.github/`).

#### 3.3 Qualité du code

| Critère | Évaluation |
|---|---|
| Structure | **Bonne** : séparation nette `repositories/` (seul accès BDD), `providers/` (I/O externes), `domain/` (logique pure testable), une route Hono par ressource. Volume modeste (environ 6 150 lignes TS pour api + voice + core, tests compris). |
| Typage | **Bon** : `strict: true`, schémas Zod uniques avec types inférés (`packages/shared/src/schemas.ts`), RPC Hono typé de bout en bout vers le dashboard, seulement 4 occurrences de `as any`, `@ts-ignore` ou `eslint-disable`. Deux versions de TypeScript coexistent (6.0.3 pour le web, 5.9.3 ailleurs). |
| Gestion d'erreurs | **Correcte avec des réserves**. Les outils LLM renvoient des messages d'erreur exploitables par le modèle, avec repli sur « demande en attente » si le calendrier échoue et compensation en cas d'échec de création d'événement. En revanche, `app.onError` renvoie **`err.message` brut au client** (`apps/api/src/app.ts`), ce qui peut divulguer des corps de réponse Google ou PostgreSQL. La journalisation se fait par `console.error` (pas de logger structuré ni de tracing). |
| Secrets en dur | **Aucun secret réel trouvé.** Les seules valeurs factices sont `sk_test_dummy` et `test-key` dans `vitest.config.ts` et `tests/setup.live.ts`. Les identifiants PostgreSQL `deskroute/deskroute` dans `docker-compose.yml` sont réservés au développement local. Les `.env` sont ignorés et des `.env.example` vides sont fournis. |
| Sécurité applicative | Le multi-tenant passe par un `agent_id` sur toutes les tables, et le LLM ne choisit jamais l'`agentId` : bonne pratique. Points faibles : (1) **pas de rate limiting** ; (2) tout utilisateur Clerk authentifié peut lancer `POST /api/onboarding`, qui **achète un numéro de téléphone** : risque d'abus de coûts si l'inscription est ouverte ; (3) l'identité de l'appelant repose sur le caller ID, falsifiable, ce que l'auteur reconnaît dans `ARCHITECTURE.md` ; (4) la dépendance à Clerk pour le jeton OAuth Google couple fortement l'authentification et l'intégration calendrier. |
| Documentation | **Très bonne** : `README.md`, `ARCHITECTURE.md` (364 lignes, décisions justifiées avec mesures), `CLAUDE.md` (règles). Commentaires concis et pertinents. |

**Bilan maturité** : c'est un **prototype avancé ou MVP mono-développeur** soigné, mais **non éprouvé en production à notre connaissance**, sans communauté, sans CI et sans garantie de maintenance.

---

### 4. Architecture

#### 4.1 Schéma textuel

```
                        Appelant (RTC, numéro US)
                                 │
                    LiveKit Phone Numbers + SIP
             (une règle de dispatch globale, filtre vide)
                                 │
                                 ▼
┌──────────────────────── apps/voice (worker LiveKit) ────────────────────────┐
│ worker.ts : connect → waitForParticipant → resolveAgent(sip.trunkPhoneNumber)│
│   → buildSessionConfig (STT AssemblyAI, LLM, TTS Cartesia, VAD Silero, Krisp)│
│   → session.say(disclosure IA + greeting)                                    │
│   → [arrière-plan] enregistrement egress R2, upsertCaller, createCall        │
│ receptionist/agent.ts  : Agent = prompt + outils + speech-guard              │
│ receptionist/prompt.ts : prompt système (services, horaires, KB ≤ 300 items) │
│ receptionist/tools.ts  : checkAvailability, bookAppointment,                 │
│                          lookupAppointments, cancelAppointment,              │
│                          createEscalation, rememberCallerName, endCall       │
│ session/summary.ts     : résumé post-appel (petit LLM)                       │
└───────────────┬──────────────────────────────────────────────┬──────────────┘
                │ import direct (même code, pas d'API)         │
                ▼                                              ▼
┌──────────── packages/core ────────────┐      ┌──── services externes ─────┐
│ domain/scheduling.ts (pur)            │      │ Google Calendar v3 (REST)  │
│ domain/business-hours.ts              │─────▶│  freeBusy / events         │
│ repositories/* (Drizzle, seul accès   │      │ Clerk (jeton OAuth Google) │
│   PostgreSQL, agentId en 1er argument)│      │ LiveKit Twirp (numéros)    │
│ providers/calendar|googleAuth|        │      │ Cloudflare R2 (audio)      │
│   telephony|storage                   │      └────────────────────────────┘
│ db/schema.ts + drizzle/*.sql          │
└───────────────▲───────────────────────┘
                │ import direct
┌───────────────┴──── apps/api (Hono) ──┐      ┌──── apps/web (React SPA) ───┐
│ /api/health, /api/onboarding/*        │◀────▶│ Clerk, TanStack Query,      │
│ /api/admin/* (clerkAuth+requireAgent) │ RPC  │ hc<AppRoutes>() typé        │
│ modules/: calls, escalations,         │ typé │ Pages : Home, Call detail,  │
│   knowledge, appointments, services,  │      │ Escalations/Queue,          │
│   settings, calendar, telephony,      │      │ Appointments, Knowledge,    │
│   metrics, agent (session de test)    │      │ Settings, Onboarding        │
└───────────────────────────────────────┘      └─────────────────────────────┘
                PostgreSQL 17 : agents, phone_numbers, callers, calls,
                escalations, knowledge_items, services, appointments
                (+ contrainte EXCLUDE appointments_no_overlap)
```

#### 4.2 Gestion de l'appel entrant

1. LiveKit reçoit l'appel SIP sur un numéro acheté via LiveKit Phone Numbers. La règle de dispatch est **unique pour tout le déploiement**.
2. `apps/voice/src/worker.ts` résout l'« agent » (le tenant) en joignant `sip.trunkPhoneNumber` à `phone_numbers.e164`, avec un cache LRU de 5 minutes et 500 entrées (`session/resolve-agent.ts`).
3. Un prompt système est construit **une fois par appel**. Il contient les services avec prix et durées, les horaires, des ancres de dates sur 7 jours (pour éviter que le LLM calcule mal les dates), toute la base de connaissances (300 items maximum) et un préfixe cacheable.
4. La divulgation « vous parlez à une IA » est jouée avant le message d'accueil (AB 2905 / SB 243 californiens), puis versionnée dans `calls.disclosure_version`.
5. Pendant la conversation, le LLM appelle des **outils exécutés dans le worker lui-même**, qui accède directement à PostgreSQL et à Google Calendar en important `packages/core`. **Aucun passage par l'API HTTP.**
6. En fin d'appel, l'outil `endCall` ou la fin de session déclenche l'extraction du transcript, un résumé par un petit LLM et la clôture de la ligne `calls`.

**Écart avec notre cible** : nous voulons un fournisseur vocal hébergé (Vapi, Retell, ElevenLabs ou LiveKit Cloud) qui **appelle notre backend** par webhooks ou appels d'outils HTTP, ce backend restant le seul centre de décision. Le modèle DeskRoute (worker LiveKit auto-hébergé qui embarque la logique métier) est **structurellement différent**. Seule la logique pure (`domain/`) et le contrat des outils sont conceptuellement transposables.

#### 4.3 Calendrier

- `packages/core/src/providers/calendar.ts` se limite à des appels REST : `calendarList` (filtré `minAccessRole=writer`), `freeBusy`, création et suppression d'événements.
- `packages/core/src/domain/scheduling.ts` (293 lignes, pur, `now` injecté) gère :
  - la conversion heure murale vers UTC en deux passes, sans librairie (`zonedWallClockToUtc`) ;
  - une grille de 15 minutes, plusieurs intervalles par jour (pause déjeuner) et des exceptions par date ;
  - le préavis minimum et l'horizon maximal ;
  - le **bloc rembourré** : `bufferBefore` et `bufferAfter` (préparation et nettoyage, transposables au trajet de l'artisan) réservent le calendrier, mais sont ignorés en bord d'ouverture ;
  - le filtre `filterByBusy` sur les plages occupées.
- Le flux de réservation (`apps/voice/src/receptionist/tools.ts`) se déroule ainsi :
  1. `checkAvailability(service enum, date?, partOfDay?)` renvoie au plus 3 créneaux avec des `slotId` opaques, gardés en mémoire pour l'appel.
  2. `bookAppointment(slotId, callerName)` revérifie `freeBusy`, puis **insère la ligne en BDD** ; la contrainte `EXCLUDE USING gist (agent_id WITH =, tstzrange(block_start, block_end) WITH &&)` sérialise les réservations concurrentes (erreur `23P01`, `drizzle/0001_booking_overlap_guard.sql`).
  3. L'événement Google est créé ensuite. En cas d'échec, le RDV est rétrogradé en `requested` et le bloc libéré.
- Le jeton Google provient de Clerk (connexion Google de l'artisan), mis en cache 50 minutes. Il n'y a pas de gestion propre des jetons de rafraîchissement : tout est délégué à Clerk.

#### 4.4 Dashboard

SPA React 19 + Vite, Clerk pour l'authentification, client RPC Hono typé (`apps/web/src/lib/client.ts`) et TanStack Query. Pages présentes dans `apps/web/src/features/` :

- Home : KPIs, journal des appels, checklist de configuration, test de l'agent dans le navigateur via LiveKit WebRTC ;
- détail d'appel avec lecteur audio (URL R2 présignée) et transcript ;
- escalades (liste et file une par une, chaque réponse alimentant la base de connaissances) ;
- RDV (bande hebdomadaire) ;
- base de connaissances ;
- paramètres (entreprise, horaires, services, agent, connexions téléphone et calendrier, compte) ;
- onboarding (nom, métier, fuseau, achat de numéro).

Le design system repose sur une palette LCH dérivée et des tests de contrat. Il est soigné mais très spécifique.

#### 4.5 Modules réellement utiles pour nous (à titre d'inspiration)

| Chemin | Intérêt pour nous |
|---|---|
| `packages/core/src/domain/scheduling.ts` (+ `scheduling.test.ts`) | Algorithme de génération de créneaux en fuseau horaire, gestion de l'heure d'été, rembourrage avant et après (transposable au **temps de trajet ou d'intervention** de l'artisan), préavis et horizon. Les **cas de test** décrivent bien les cas limites à couvrir. |
| `packages/core/drizzle/0001_booking_overlap_guard.sql` | Idée de la **contrainte d'exclusion PostgreSQL** `btree_gist` + `tstzrange` comme verrou final anti double-réservation. Très pertinent pour nous, y compris pour le **dispatch** : éviter d'affecter deux RDV simultanés au même partenaire. |
| `apps/voice/src/receptionist/tools.ts` | Contrat d'outils « intention, puis identifiant opaque » (`slotId`) ; re-vérification avant écriture ; ordre « ligne BDD d'abord, événement calendrier ensuite, compensation en cas d'échec » ; messages d'erreur orientés vers « la prochaine action » du LLM ; enum dynamique des services dans le schéma d'outil. |
| `apps/voice/src/receptionist/speech-guard.ts` | Principe « un tour parle OU appelle un outil ». À vérifier : les plateformes hébergées (Vapi, Retell) gèrent ce point différemment. |
| `packages/core/src/repositories/escalations.ts` + module `escalations` | Boucle « question sans réponse → file pour l'artisan → réponse ajoutée à la base de connaissances », avec insertion d'abord et index unique partiel pour la déduplication. |
| `packages/core/src/db/schema.ts` | Modèle de données multi-tenant (`agent_id` partout), séparation `callers`/`calls`, nom du service figé au moment de la réservation, `disclosure_version` pour l'audit, refus de toute identité fictive pour un numéro masqué. |
| `ARCHITECTURE.md`, section « Decisions » | Retours d'expérience mesurés sur la latence vocale (pas de phrase d'attente, pas de TTS préemptive, détection de fin de tour). Utiles si nous choisissons LiveKit. |
| `apps/voice/src/receptionist/greeting.ts` | Principe d'une **divulgation IA imposée par la plateforme, non modifiable et versionnée**. À transposer au cadre européen (AI Act, obligation de transparence de l'art. 50 ; information RGPD sur l'enregistrement). |

---

### 5. Verdict par brique

Rappel : du fait de l'AGPL, **aucune brique n'est classée « RÉUTILISER le code »** pour un SaaS fermé. Même si la licence le permettait, peu de code serait réutilisable tel quel (US, anglais, worker LiveKit autonome).

| Brique | Verdict | Justification |
|---|---|---|
| Logique de créneaux (`packages/core/src/domain/scheduling.ts`, `business-hours.ts`) | **S'INSPIRER** (réécrire) | C'est la meilleure brique : pure et bien testée. AGPL interdit la copie. Réimplémenter l'algorithme (grille, intervalles multiples, exceptions, préavis et horizon, rembourrage, conversion de fuseau) avec nos propres tests, et ajouter le temps de trajet et les zones d'intervention propres aux artisans. Envisager Temporal ou `date-fns-tz` plutôt que l'arithmétique maison. |
| Anti double-réservation (`drizzle/0001_booking_overlap_guard.sql`, `repositories/appointments.ts`) | **S'INSPIRER** | L'idée (contrainte `EXCLUDE` `tstzrange` + `btree_gist`, puis réservation de la ligne avant l'événement calendrier) n'est pas protégeable en tant que telle. Réécrire notre propre migration. À étendre au dispatch vers les partenaires. |
| Contrat des outils LLM (`apps/voice/src/receptionist/tools.ts`) | **S'INSPIRER** | Le pattern est bon (identifiants opaques, re-vérification, erreurs indiquant l'action suivante, enum des services). Chez nous, ces outils seront des **endpoints de notre backend** appelés par Vapi, Retell ou ElevenLabs. **Ne pas copier les descriptions ni les textes.** |
| Prompt système (`apps/voice/src/receptionist/prompt.ts`) | **S'INSPIRER** (principes seulement) | Retenir les principes : ancres de dates fournies au LLM, faits dans le prompt et procédures dans les outils, préfixe cacheable. Les textes sont protégés, en anglais et propres aux US. Écrire nos prompts en français pour le métier de plombier et de chauffagiste (urgence fuite ou panne, qualification). |
| Garde de parole (`speech-guard.ts`) | **S'INSPIRER** | Pertinent seulement si nous restons sur LiveKit Agents. Avec une plateforme hébergée, vérifier son comportement natif. |
| Worker vocal LiveKit (`apps/voice/src/worker.ts`, `session/*`) | **IGNORER** (ou s'inspirer si choix de LiveKit) | L'architecture est opposée à notre principe « backend seul centre de décision » : le worker accède directement à la BDD. STT en anglais en dur, voix Cartesia fixe. Les notes de latence d'`ARCHITECTURE.md` restent intéressantes si LiveKit est retenu. |
| Téléphonie (`providers/telephony.ts`, onboarding avec achat de numéro) | **IGNORER** | Numéros US uniquement via LiveKit Phone Numbers. Pour la France, il faut des numéros +33 auprès de l'opérateur ou du fournisseur vocal, plus le renvoi d'appel depuis la ligne de l'artisan (sur non-réponse ou occupation). |
| Intégration Google Calendar (`providers/calendar.ts`, `googleAuth.ts`) | **S'INSPIRER** | Le REST direct (freeBusy, création et suppression d'événements, filtre `minAccessRole=writer`) est trivial et documenté par Google. Le couplage à Clerk pour le jeton OAuth est déconseillé : gérer nous-mêmes OAuth avec un jeton de rafraîchissement chiffré en base, et ajouter les webhooks de synchronisation (`events.watch`). |
| Escalade → base de connaissances (`repositories/escalations.ts`, `knowledge.ts`, pages `escalations/`) | **S'INSPIRER** | Très bonne boucle produit pour les artisans (« répondez une fois, l'IA saura »). À réimplémenter, éventuellement avec une notification SMS ou WhatsApp à l'artisan. |
| Schéma de données (`packages/core/src/db/schema.ts`) | **S'INSPIRER** | Bonnes pratiques (multi-tenant par `agent_id`, aucune ligne d'appelant pour un numéro masqué, nom du service figé au moment du RDV, audit de la divulgation). Il manque chez nous : partenaires, dispatch, commissions, zones géographiques, types d'urgence. |
| Enregistrement, transcript et résumé (`providers/storage.ts`, `session/summary.ts`, `transcript.ts`) | **S'INSPIRER** (principe) | Principe utile : une seule valeur dérivée commande à la fois l'annonce d'enregistrement et l'enregistrement effectif. Les fournisseurs hébergés fournissent nativement l'enregistrement et le transcript. Prévoir une durée de conservation conforme au RGPD et une base légale. |
| Divulgation IA (`greeting.ts`, `packages/shared`) | **S'INSPIRER** | Le principe d'un texte imposé par la plateforme, non modifiable par l'artisan et versionné, est à reprendre. Le contenu doit être adapté au droit européen et français (AI Act, RGPD, information sur l'enregistrement). |
| API HTTP Hono (`apps/api/src/*`) | **IGNORER** (ou s'inspirer pour le style) | Le CRUD est classique. Le pattern Hono RPC typé + `zod-validator` est intéressant si nous choisissons Hono, mais la version embarquée a déjà des advisories (GHSA-h7mg-cq63-vhpq). Le handler d'erreurs divulgue `err.message`. Il n'y a ni rate limiting ni garde-fou de coût à l'onboarding. |
| Authentification Clerk (`middleware/auth.ts`, `features/auth`) | **IGNORER** | C'est un choix de fournisseur, pas du code à valeur ajoutée. Mono-utilisateur par tenant (`clerk_user_id` unique sur `agents`). |
| Dashboard React (`apps/web/src/features/*`) | **S'INSPIRER** (UX seulement) | L'organisation des écrans est bonne : note de passation, checklist de configuration, file d'escalades, bande hebdomadaire des RDV, test de l'agent dans le navigateur. Les captures `screenshots/*.png` servent de référence. Le code et le design system (`index.css`, LCH) sont trop spécifiques et sous AGPL. |
| Dispatch partenaires et commissions d'apport d'affaires | **N/A (absent)** | **Aucune brique** dans DeskRoute. C'est entièrement à concevoir chez nous : notre différenciation. |
| Tests (`scheduling.test.ts`, `booking-overlap.int.test.ts`, `tools.test.ts`) | **S'INSPIRER** | Bonne liste de cas limites : heure d'été, fermeture le jour même, pause déjeuner, concurrence de réservation. Réécrire nos tests à partir de ces scénarios, sans copier le code. |

#### Recommandations finales

1. **Aucune copie de code**, de prompts, de SQL ni de styles. Lecture à titre d'inspiration seulement, avec une conception indépendante documentée.
2. Reprendre dans **notre spécification fonctionnelle** (en nos propres mots) : contrainte d'exclusion PostgreSQL, bloc rembourré (+ trajet), créneaux opaques re-vérifiés, ordre BDD puis calendrier avec compensation, boucle escalade → base de connaissances, divulgation IA versionnée, refus des identités fictives.
3. Ne pas s'appuyer sur ce projet comme dépendance : un seul mainteneur, aucune communauté, aucune CI, inactif depuis le 2026-09-18, dépendances déjà en retard.
4. Faire valider par un juriste la ligne « inspiration contre copie » avant d'industrialiser, surtout si un développeur a déjà eu le code DeskRoute sous les yeux en codant.

---

### Sources (consultées le 2026-11-06)

- Dépôt GitHub : https://github.com/PrabhatMattoo/DeskRoute
- API GitHub, métadonnées : https://api.github.com/repos/PrabhatMattoo/DeskRoute
- API GitHub, contributeurs : https://api.github.com/repos/PrabhatMattoo/DeskRoute/contributors?per_page=100&anon=1
- API GitHub, commits : https://api.github.com/repos/PrabhatMattoo/DeskRoute/commits?sha=main
- Texte AGPL-3.0 : https://www.gnu.org/licenses/agpl-3.0.html (et le fichier `LICENSE` du dépôt)
- FAQ GPL, agrégat contre œuvre combinée : https://www.gnu.org/licenses/gpl-faq.html#MereAggregation
- Directive 2009/24/CE : https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32009L0024
- CJUE, *SAS Institute*, C-406/10 (2 mai 2012) : https://curia.europa.eu/juris/liste.jsf?num=C-406/10
- Advisories Hono : https://github.com/honojs/hono/security/advisories ; https://github.com/honojs/hono/security/advisories/GHSA-h7mg-cq63-vhpq ; https://github.com/honojs/hono/security/advisories/GHSA-g6gw-c38x-mqfc ; https://osv.dev/vulnerability/GHSA-w62v-xxxg-mg59
- Drizzle CVE-2026-39356 : https://osv.dev/vulnerability/GHSA-gpj5-g38j-94v9 ; https://advisories.gitlab.com/npm/drizzle-orm/CVE-2026-39356/
- Vite CVE-2026-39364 : https://advisories.gitlab.com/npm/vite/CVE-2026-39364/
- rolldown-vite (dépréciation) : https://registry.npmjs.org/rolldown-vite
- React Router : https://www.sentinelone.com/vulnerability-database/cve-2026-53667/ ; https://releases.sh/release/rel_m9jqDdOnpZSX5sVNo6UuR-seven-react-router-vulnerabilities-upgrade-to-7-15-1 ; https://github.com/github/advisory-database/pull/8966
- Clerk : https://advisories.gitlab.com/npm/@clerk/hono/CVE-2026-34076/ ; https://db.gcve.eu/vuln/cve-2026-42349
- LiveKit Agents (npm) : https://registry.npmjs.org/@livekit/agents

---

## Audit du dépôt OpenFieldService (clawnify/OpenFieldService)

- **Contexte** : évaluation pour un SaaS commercial fermé (« secrétaire téléphonique IA » pour artisans, dispatch vers des partenaires, commission d'apport d'affaires). Stack cible : TypeScript/Node.js, PostgreSQL, dashboard web.
- **Clone audité** : `C:\dev\automatisation-artisant\research\OpenFieldService`, HEAD `e23c1d4` (2026-10-20).
- **Méthode** : lecture seule. Aucun script, aucune installation, aucun build, aucun test exécuté. Analyse via `git log`/`git show`, lecture des sources, API GitHub publique, registre npm, bases d'advisories.
- **Date de consultation des sources web** : 2026-11-06.

---

### 0. Synthèse

OpenFieldService est un **petit CRUD de gestion d'interventions** (environ 6 500 lignes en tout, un seul auteur, 7 mois d'existence). Il tourne sur **Cloudflare Workers + D1 (SQLite)** et s'appuie sur des paquets **`@clawnify/*` sans licence** publiés par le même auteur. Malgré l'argumentaire du README, il n'a **aucun moteur de dispatch** : « dispatch » veut seulement dire choisir un technicien à la main dans une liste déroulante. Il n'a ni authentification, ni multi-tenant, ni gestion de zones, de compétences, de disponibilités ou de conflits d'agenda. Une vulnérabilité critique (accès non authentifié à toute l'API) est signalée dans l'issue #15, toujours ouverte. **Verdict global : s'en inspirer pour quelques éléments du modèle de données, ne pas réutiliser le code.**

---

### 1. Licence

#### 1.1 Constats

| Élément | Constat | Preuve |
|---|---|---|
| Fichier `LICENSE` | Présent. **MIT**, « Copyright (c) 2026 Clawnify » | `LICENSE`, ajouté au commit `0147eaf` (2026-06-04, « Add MIT license ») |
| `package.json` | **Aucun champ `"license"`**. `"private": true`, nom `@clawnify/open-fieldservice` | `package.json` |
| En-têtes de fichiers | Aucun en-tête de copyright ou SPDX dans les sources (`.ts`, `.tsx`, `.mjs`, `.js`, `.css`) | recherche dans tout le dépôt |
| README | « MIT (lien vers LICENSE) » aujourd'hui, mais **« AGPL-3.0 » du 2026-04-04 au 2026-09-23** | commit initial `d75805a` (README : `AGPL-3.0`), corrigé au commit `aacfc9c` (#18) après l'issue #17 « README license section says AGPL-3.0, but LICENSE file is MIT » |
| GitHub | Licence détectée : MIT (SPDX `MIT`) | API GitHub `repos/clawnify/OpenFieldService` |
| Auteurs | Les 29 commits viennent d'un seul auteur (Riccardo « pallaoro » Pallaoro, sous 3 identités). Aucun trailer `Co-authored-by`. Seule PR externe : #5 (cryptorevel), **fermée sans fusion** | `git shortlog -sne`, API contributors, liste des issues/PR |

**Historique de la licence** : du 04/04 au 04/06/2026, le dépôt n'avait aucun fichier LICENSE et le README annonçait l'AGPL-3.0. Du 04/06 au 23/09/2026, les deux étaient contradictoires (LICENSE MIT, README AGPL). Depuis le 23/09/2026, tout est cohérent en MIT. L'auteur est seul titulaire des droits, donc ce changement de licence est valable. Il reste une petite ambiguïté juridique sur les commits antérieurs au 04/06/2026, pour qui en aurait obtenu une copie sous l'annonce AGPL. **En pratique, si l'on reprend quoi que ce soit, il faut partir d'un commit postérieur ou égal à `aacfc9c` et archiver le LICENSE et le README de ce commit comme preuve.**

#### 1.2 Conséquences pour un SaaS fermé

- **MIT** : usage commercial, modification et non-publication du code autorisés. Seule obligation : **conserver la notice de copyright (« Copyright (c) 2026 Clawnify ») et le texte de la licence MIT dans toute copie ou portion substantielle** (par exemple un fichier `THIRD_PARTY_NOTICES` dans le dépôt privé, et dans le bundle client si du code frontend est repris). Pas de copyleft : un SaaS n'a rien à publier.
- **Réécrire en s'inspirant des idées** (schéma, statuts, patterns) ne crée aucune obligation, puisque les idées et les modèles de données génériques ne sont pas protégés.

#### 1.3 Licences des dépendances : point bloquant

| Dépendance | Licence | Risque |
|---|---|---|
| `@clawnify/app` 0.2.1 (dernière 0.4.5) | **Aucune licence déclarée** (pas de champ `license` ni `repository` sur npm) | **Élevé** : sans licence, c'est « tous droits réservés » par défaut. Le paquet fournit `createApp`, `createRoute`, `z` et `OpenAPIHono` au serveur |
| `@clawnify/db` 0.4.2 (dernière 0.4.3) | **Aucune licence déclarée** | **Élevé** : c'est la couche d'accès aux données (`query`, `get`, `run`) |
| `@clawnify/routes` 0.2.2 (dernière 0.3.0, transitive) | **Aucune licence déclarée** | **Élevé** |
| hono, @hono/zod-openapi, zod, preact, vite, drizzle-orm, lucide-preact, @phosphor-icons/react, wrangler | MIT ou Apache-2.0 / MIT (licences permissives connues) | Faible |

Aucune dépendance en GPL, AGPL, SSPL ou BSL n'a été repérée dans les dépendances directes. Les licences transitives n'ont pas été vérifiées une par une, faute d'installation. **En revanche, le code serveur ne peut pas fonctionner sans les trois paquets `@clawnify/*`, qui ne sont pas sous licence.** Le serveur n'est donc pas réutilisable tel quel dans un produit commercial sans autorisation écrite de l'auteur.

---

### 2. Stack et dépendances

#### 2.1 Stack réelle (le README est en partie obsolète)

| Couche | Réalité dans le code | Ce qu'en dit le README |
|---|---|---|
| Runtime serveur | **Cloudflare Workers** (`wrangler.toml`, `main = "src/server/index.ts"`, `nodejs_compat`) | « Hono, Node.js » |
| Base de données | **Cloudflare D1 (SQLite)** via `@clawnify/db` (adaptateur Drizzle « dual-binding » D1 ou Clawnify Storage) | « SQLite (better-sqlite3) » (migration abandonnée au commit `680e56d`) |
| API | Hono + `@hono/zod-openapi`, encapsulés par `@clawnify/app` (`createApp`) | idem |
| Front | Preact 10 + Vite 6, routage pushState maison | idem |
| Tests | `node:test` (natif) | — |
| Gestionnaire de paquets | pnpm (lockfile v9) | — |

Le README mentionne aussi un fichier `src/server/dev.ts`, qui n'existe plus.

#### 2.2 Versions exactes (résolues dans `pnpm-lock.yaml`)

| Paquet | Plage dans `package.json` | Version verrouillée | Type |
|---|---|---|---|
| @clawnify/app | ^0.2.1 | 0.2.1 | prod (propriétaire, sans licence) |
| @clawnify/db | ^0.4.2 | 0.4.2 (dépend de drizzle-orm 0.45.2) | prod (propriétaire, sans licence) |
| @clawnify/routes | — (transitive) | 0.2.2 | prod (propriétaire, sans licence) |
| hono | ^4.6.0 | **4.12.10** | prod |
| @hono/zod-openapi | ^0.18.0 | 0.18.4 | prod |
| zod | ^3.24.0 | 3.25.76 | prod |
| preact | ^10.25.0 | 10.29.1 | prod |
| lucide-preact | ^0.575.0 | 0.575.0 | prod |
| @phosphor-icons/react | ^2.1.10 | 2.1.10 (tire react 19.3.0 en dépendance optionnelle) | prod |
| drizzle-orm | — (transitive) | 0.45.2 | prod |
| vite | ^6.0.0 | **6.4.1** | dev |
| @preact/preset-vite | ^2.9.0 | 2.10.5 | dev |
| wrangler | ^4.0.0 | 4.93.1 (miniflare 4.20260520.0, undici 7.24.8, esbuild 0.25.12 / 0.27.x) | dev |
| typescript | ^5.7.0 | 5.9.3 | dev |
| concurrently | ^9.0.0 | 9.2.1 | dev |

Le projet embarque deux bibliothèques d'icônes (lucide et phosphor), ce qui est redondant. Phosphor fait aussi entrer React en plus de Preact.

#### 2.3 Vulnérabilités connues (versions verrouillées)

| Paquet@version | Advisory | Gravité | Version corrigée | Exposition réelle ici |
|---|---|---|---|---|
| hono@4.12.10 | CVE-2026-39407 (contournement de `serveStatic` par des slashes répétés) | — | 4.12.12 | `serveStatic` n'est pas utilisé dans `src/`, ce qui reste à vérifier dans `@clawnify/app` |
| hono@4.12.10 | GHSA-9vqf-7f2p-gf9v (middleware de limite de taille du corps) | — | 4.12.16 | Middleware non utilisé dans `src/` |
| hono@4.12.10 | Série d'advisories d'août à novembre 2026 (GHSA-g6gw-c38x-mqfc `parseBody` DoS, GHSA-h7mg-cq63-vhpq RegExpRouter qui saute le middleware wildcard, GHSA-4m76-xfj5-7975 `mount()`, GHSA-46wx-v44x-9hh2 `csrf()`, etc.) | Modérée | dernière 4.12.x | Probablement concernée pour certaines (routeur). Mise à jour obligatoire |
| vite@6.4.1 | CVE-2026-39363 (lecture arbitraire de fichiers via WebSocket `fetchModule`), CVSS v4 8.2 | Haute | 6.4.2 | Serveur de développement uniquement |
| vite@6.4.1 | CVE-2026-39364 (traversée de répertoire, contournement de `server.fs.deny`), CVSS 7.5 | Haute | 6.4.3 | Serveur de développement uniquement |
| drizzle-orm@0.45.2 | CVE-2026-39356 / GHSA-gpj5-g38j-94v9 (injection SQL via identifiants) | Haute | **0.45.2 (déjà corrigé)** | OK |
| undici@7.24.8 (transitive de wrangler) | Contournement de validation TLS dans BalancedPool (plage 7.24.1 à <7.29.1 selon Patchstack) | Haute | voir l'advisory | Outillage de développement uniquement |
| **Application elle-même** | **Issue #15 : « critical vulnerability… unauthenticated access to customer personal data, invoice and financial data, and delete or write operations on every API endpoint »**, ouverte le 2026-09-20 et **toujours ouverte**. Pas de `SECURITY.md`, pas de signalement privé | **Critique** | aucune | Confirmé par la lecture du code : **aucun middleware d'authentification ou d'autorisation** dans `src/server/index.ts` ni `src/server/equipment.ts`, aucune notion d'utilisateur ou de tenant |

#### 2.4 Dépendance à une plateforme propriétaire (Clawnify)

Le projet est en réalité un **template de la plateforme Clawnify** (app.clawnify.com) :
- `clawnify.json` : manifeste de déploiement Clawnify (schéma `https://app.clawnify.com/schema/v1/clawnify.json`, prompts de personnalisation par IA, `agent.md`) ;
- `manifest.json` : liste de fichiers pour la plateforme ;
- `agent.md` : instructions destinées à l'agent IA de Clawnify pour personnaliser le template ;
- bouton « Deploy with Clawnify » dans le README ;
- `@clawnify/db` détecte automatiquement « D1 ou le binding Clawnify Storage » ;
- `src/client/tokens.css` : « Clawnify app instruction tokens » ;
- `pnpm-workspace.yaml` : exceptions `minimumReleaseAgeExclude` pour `@clawnify/app@0.1.0` et `@clawnify/routes@0.2.1`.

Les paquets `@clawnify/*` (mainteneurs npm : `pallaoro`, `ricalla`) n'ont **ni dépôt source public déclaré, ni licence**. Ils évoluent vite (0.2.1 vers 0.4.5 en deux mois) et créent donc un **verrouillage fournisseur** et un risque juridique.

---

### 3. Maturité

| Indicateur | Valeur | Source |
|---|---|---|
| Création du dépôt | 2026-04-04 | API GitHub (`created_at`) |
| Dernier commit | 2026-10-20 (`e23c1d4`, modification de `clawnify.json`), poussé le 2026-10-21T04:50:42Z | `git log`, API GitHub (`pushed_at`) |
| Dernier commit fonctionnel | 2026-10-06 (#20 « Streamline the job booking form ») | `git log` |
| Commits | **29 au total**. Le clone n'est pas superficiel (`git rev-parse --is-shallow-repository` = false) et GitHub affiche aussi 29 commits sur `main` : l'historique est complet | git, GitHub |
| Contributeurs | **1** (pallaoro, 29 contributions) | API contributors |
| Popularité | 58 étoiles, 23 forks, 2 watchers, aucune release ni tag | GitHub |
| Issues | 1 ouverte (#15, sécurité), environ 20 issues/PR au total, quasiment toutes créées et fusionnées par l'auteur | API issues |
| Activité | Développement par rafales (04/04 ; 15/09 avec 6 PR le même jour ; 22-24/09). Contenus marketing importants (bannières, « SEO Keywords », previews conceptuelles) | git log |
| CI | Un seul workflow : `.github/workflows/sync-branches.yml`, qui synchronise `main` et `master`. **Aucune CI de tests, de lint ou de typecheck** | dépôt |

#### Tests

- Framework : **`node:test` + `node:assert`** (natifs), lancés par `node --test tests/*.test.mjs`. **18 tests** répartis en 6 fichiers :
  - `tests/equipment.test.mjs` (10) : tests d'intégration qui démarrent `wrangler dev` sur une D1 locale, couvrant la migration UUID, les sites et équipements, les créations concurrentes et la facturation ;
  - `tests/uuid-migration.test.mjs` (3) : migration en mémoire avec `node:sqlite` ;
  - `tests/offline.test.mjs` (2), `tests/calendar.test.mjs` (1), `tests/service-worker.test.mjs` (1), `tests/previews.test.mjs` (1).
- **Aucun test** sur la logique des jobs ou techniciens elle-même (statuts, assignation, planning), ni sur l'API cœur, en dehors des parcours liés aux équipements.
- Aucun test n'a été exécuté, conformément aux règles de l'audit.

#### Qualité du code

- **Points positifs** : TypeScript `strict`, validation Zod et schémas OpenAPI sur toutes les routes, requêtes SQL paramétrées. Les mises à jour dynamiques (`UPDATE ... SET ${k} = ?`) ne prennent que les clés du schéma Zod (les clés inconnues sont retirées), donc pas d'injection. Compteurs atomiques `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` pour les libellés `JOB-n`/`INV-n`. Migration UUID soignée (`scripts/uuid-migration.mjs`, un seul batch atomique, vérification des clés étrangères). Historique des équipements géré par des triggers SQL.
- **Points négatifs** :
  - fichier monolithique `src/server/index.ts` (1 465 lignes : routes, SQL et logique mêlés, aucune couche service ou repository) ;
  - `status` et `priority` sont des **`z.string()` libres côté serveur**, sans `CHECK` SQL ni contrôle des transitions (l'enum n'existe que dans `src/client/types.ts`) ;
  - montants en **`REAL` (flottants)**, TVA à 0 par défaut ;
  - la facture générée depuis un job (`POST /api/jobs/:id/invoice`) passe par **plusieurs `run()` séparés, sans transaction ni batch** ;
  - `DELETE` en dur sur les jobs et factures ;
  - champs de récurrence (`is_recurring`, `recurrence_interval`, `next_recurrence_date`) **stockés mais jamais exploités** (aucun générateur) ;
  - aucune détection de double réservation ;
  - fichier `.DS_Store` versionné.
- **Documentation** : README long mais orienté marketing et partiellement faux (stack, `dev.ts`, schéma « Data Model » incomplet qui omet `sites`, `assets` et `asset_history`). La spécification OpenAPI est générée (`/api/openapi.json`).

**Bilan maturité** : prototype ou template de démonstration d'un seul développeur, sans auth, avec une faille critique ouverte et sans CI. Ce n'est pas « production-ready » malgré ce qu'affirme le README.

---

### 4. Architecture

#### 4.1 Modules

```
src/server/index.ts       API Hono : stats, jobs, notes, checklist, customers, technicians,
                          service-types, schedule, materials, invoices, invoice-from-job, seed
src/server/equipment.ts   Sous-app : sites, assets (équipements), asset_history
src/server/schema.sql     DDL SQLite (14 tables + triggers d'historique)
src/server/db.ts          Ré-export de @clawnify/db (query/get/run)
src/client/**             SPA Preact : dashboard, schedule-view (grille semaine),
                          job-list/detail, customers, technicians, invoices, materials,
                          offline (Cache API + service worker en lecture seule)
scripts/uuid-migration.mjs, setup-db.mjs   Migration des IDs INTEGER vers UUID
```

#### 4.2 Modèle de données (`src/server/schema.sql`)

| Entité | Champs clés | Remarques |
|---|---|---|
| `customers` | name, email, phone, address, city, state, zip, notes | Adresse format US (`state`), pas de géolocalisation |
| `technicians` | name, email, phone, color, **active (0/1)** | **Pas** de compétences, zones, horaires, capacité, lien vers une entreprise ni calendrier |
| `service_types` | name, description, default_duration, default_price, color | Catalogue, utile comme « spécialités » simplifiées |
| `jobs` | identifier (`JOB-n`), customer_id, asset_id, technician_id (nullable), service_type_id, **status**, **priority**, scheduled_date (TEXT), scheduled_time (TEXT, défaut 09:00), duration (min), price, address (copie figée à la création), notes, completion_notes, champs de récurrence | Date et heure séparées en texte, sans fuseau horaire |
| `job_notes` | job_id, content | Journal d'activité libre |
| `job_checklist` | job_id, label, checked, sort_order | |
| `materials` / `job_materials` | stock, coût unitaire / quantités par job | |
| `invoices` / `invoice_lines` | identifier `INV-n`, status, subtotal, tax_rate, tax_amount, total, due_date, paid_date | Montants en `REAL` |
| `sites` | customer_id, address, contacts, timezone, access_instructions, safety_notes | Notion intéressante pour les infos d'accès |
| `assets` | site_id, serial_number (unique par client), manufacturer, model, status (`in_service`/`out_of_service`/`retired`, avec `CHECK`), garanties | Parc d'équipements (chaudières, ballons…) |
| `asset_history` | asset_id, job_id (référence logique), summary, details | Alimentée par des triggers : registered, moved, status changed, job linked/updated/unlinked/deleted, note |
| `_meta` | clé/valeur (compteurs, préfixes) | |

#### 4.3 Statuts et transitions

- **Job** (côté client uniquement, `src/client/types.ts:3`) : `scheduled | confirmed | in_progress | completed | cancelled`. Priorité : `low | normal | high | urgent`.
- **Facture** : `draft | sent | paid | overdue | cancelled`.
- **Transitions : aucune machine à états.** `src/client/components/job-detail.tsx:9` affiche un bouton par statut, et `PUT /api/jobs/:id` accepte n'importe quelle chaîne. `overdue` n'est jamais calculé automatiquement.

#### 4.4 Logique d'assignation et de dispatch

- Assignation **manuelle** : `technician_id` est fourni dans `POST/PUT /api/jobs` (choisi dans une liste déroulante, `GET /api/technicians/all` qui renvoie les techniciens `active = 1`).
- « Charge » d'un technicien : simple `COUNT` des jobs `scheduled/confirmed/in_progress` (`src/server/index.ts`, route `listTechnicians`).
- Planning : `GET /api/schedule?start&end&technician_id`, une liste de jobs filtrée par date.
- **Absents** : filtrage par zone ou distance, compétences, disponibilités et créneaux libres, détection de chevauchement, sollicitation ou offre à un technicien, acceptation ou refus, timeouts, escalade, multi-entreprise, partenaires, commissions, notifications (SMS, e-mail, push), intégration calendrier externe (Google Calendar), webhooks, file de travaux.

**L'image « dispatch » du README (`previews/dispatch.png`) est explicitement présentée comme une « conceptual UI illustration ».** Elle ne correspond à aucune fonctionnalité réelle.

#### 4.5 Éléments réellement utiles pour nous

| Chemin | Intérêt pour notre projet |
|---|---|
| `src/server/schema.sql` (tables `jobs`, `customers`, `service_types`, `sites`, `assets`, `asset_history`) | Base d'inspiration pour notre modèle PostgreSQL : intervention avec adresse figée, priorité, durée, prix ; **site** avec instructions d'accès et consignes de sécurité ; **parc d'équipements** (chaudière : marque, modèle, numéro de série, garantie) très pertinent pour les chauffagistes |
| Triggers `asset_*` dans `schema.sql` | Pattern d'**historique ou d'audit en base**, à transposer en table d'événements append-only (utile pour tracer le dispatch et les commissions) |
| `nextIdentifier()` dans `src/server/index.ts` | Libellés lisibles atomiques (`JOB-42`). À transposer en `SEQUENCE` PostgreSQL |
| Requête `getJob` dans `src/server/index.ts` (contexte client : nombre de jobs, dernier service, CA payé) | Idée utile pour donner du contexte à l'IA vocale (« client connu, dernière visite le… ») |
| `createJob` : adresse par défaut site, puis client ; durée et prix par défaut depuis le type de service | Règles de pré-remplissage reproductibles |
| `src/client/offline.ts`, `public/service-worker.js` | Lecture hors ligne des fiches du jour, éventuellement pour une future app mobile de l'artisan |
| `src/client/calendar.ts` | Trivial (bornes de semaine). Sans intérêt |

Il n'y a **rien de réutilisable pour le moteur de dispatch** (filtrage, sollicitation séquentielle, acceptation, commissions) : tout est à concevoir de notre côté.

---

### 5. Verdict par brique

| Brique | Verdict | Justification |
|---|---|---|
| Serveur API (`src/server/index.ts`, `equipment.ts`) | **IGNORER** (code) | Dépend de `@clawnify/app` et `@clawnify/db` sans licence, conçu pour Cloudflare D1/SQLite et non Node/PostgreSQL, sans auth ni multi-tenant, faille critique ouverte (#15), fichier monolithique |
| Couche DB (`src/server/db.ts`, `@clawnify/db`) | **IGNORER** | Paquet propriétaire non licencié, adaptateur D1/Clawnify Storage hors de notre stack |
| Modèle de données interventions, clients, sites, équipements (`schema.sql`) | **S'INSPIRER** (réécrire en PostgreSQL) | Bon découpage métier (site avec accès et sécurité, équipements avec garantie, adresse figée sur l'intervention). À compléter : `timestamptz`, `numeric` pour l'argent, enums avec `CHECK`, tenant, géolocalisation, compétences |
| Statuts d'intervention et de facture | **S'INSPIRER** | La liste `scheduled/confirmed/in_progress/completed/cancelled` est un point de départ, mais il faut une vraie machine à états côté backend, avec les états du dispatch (`pending_dispatch`, `offered`, `accepted`, `declined`, `expired`…) |
| Historique par triggers (`asset_history`) | **S'INSPIRER** | Pattern d'audit pertinent, à généraliser en journal d'événements (dispatch, commissions) |
| Compteurs de libellés atomiques | **S'INSPIRER** | Une `SEQUENCE` PostgreSQL par tenant fait l'équivalent |
| Assignation et « dispatch » technicien | **IGNORER** | Simple choix manuel dans une liste déroulante. Aucun algorithme de filtrage, sollicitation ou acceptation |
| Planning et agenda (`/api/schedule`, `schedule-view.tsx`) | **IGNORER** | Liste de jobs par date, sans créneaux, sans détection de conflits, sans Google Calendar |
| Facturation (`invoices`, `invoiceFromJob`) | **IGNORER** | Montants en flottants, aucune transaction, TVA absente : non conforme aux exigences françaises (mentions obligatoires, numérotation continue, facturation électronique 2026-2027). Aucun lien avec la commission d'apport |
| Matériaux, checklist | **IGNORER** (hors périmètre pour le MVP) | Pas notre cœur de métier (secrétariat IA et dispatch) |
| Front Preact (`src/client/**`) | **IGNORER** (éventuellement s'inspirer de l'UX) | Pas de stack cible déclarée côté UI, couplé au design system Clawnify, aucune notion d'utilisateur. Les écrans « fiche intervention » et « grille semaine » peuvent servir de référence visuelle |
| Mode hors ligne (`offline.ts`, `service-worker.js`) | **S'INSPIRER** (plus tard) | Approche saine (lecture seule, pas de file d'écritures, purge des données), pertinente pour une future PWA de l'artisan |
| Migration UUID (`scripts/uuid-migration.mjs`) | **IGNORER** | Spécifique à leur historique SQLite. Nous partons directement sur des UUID dans PostgreSQL |
| Spécification OpenAPI via zod-openapi | **S'INSPIRER** | Bonne pratique (contrat d'API typé) à reproduire avec `@hono/zod-openapi` ou équivalent sous Node |

**Recommandation finale** : ne copier aucune ligne de code (risque juridique sur `@clawnify/*`, et le code n'a pas la qualité d'un produit). Utiliser le dépôt comme **référence de modèle de données** pour les interventions, sites et équipements. Le moteur de dispatch, l'authentification et le multi-tenant, l'intégration Google Calendar, la machine à états et le suivi des commissions sont à concevoir entièrement. Si un fichier venait malgré tout à être repris, partir d'un commit postérieur ou égal à `aacfc9c` et conserver la notice « Copyright (c) 2026 Clawnify » avec le texte MIT.

---

### Sources (consultées le 2026-11-06)

- Dépôt GitHub : https://github.com/clawnify/OpenFieldService
- API GitHub, métadonnées (étoiles, forks, `created_at`, `pushed_at`, licence) : https://api.github.com/repos/clawnify/OpenFieldService
- API GitHub, contributeurs : https://api.github.com/repos/clawnify/OpenFieldService/contributors
- API GitHub, issues et PR (dont #15 sécurité et #17 licence) : https://api.github.com/repos/clawnify/OpenFieldService/issues?state=all
- Issue #15 : https://github.com/clawnify/OpenFieldService/issues/15
- Issue #17 : https://github.com/clawnify/OpenFieldService/issues/17
- npm `@clawnify/app` (pas de licence, dernière 0.4.5) : https://registry.npmjs.org/@clawnify/app
- npm `@clawnify/db` (pas de licence, dépend de drizzle-orm ^0.45.2) : https://registry.npmjs.org/@clawnify/db
- npm `@clawnify/routes` (pas de licence) : https://registry.npmjs.org/@clawnify/routes
- Advisories Hono : https://github.com/honojs/hono/security/advisories
- Hono CVE-2026-39407 : https://exploit-intel.com/vuln/CVE-2026-39407
- Hono GHSA-9vqf-7f2p-gf9v (AIKIDO-2026-10704) : https://intel.aikido.dev/cve/AIKIDO-2026-10704
- Vite CVE-2026-39363 : https://osv.dev/CVE-2026-39363 , https://advisories.gitlab.com/npm/vite/CVE-2026-39363/
- Vite CVE-2026-39364 : https://cloud.projectdiscovery.io/library/CVE-2026-39364
- Drizzle ORM CVE-2026-39356 / GHSA-gpj5-g38j-94v9 : https://osv.dev/vulnerability/CVE-2026-39356
- Undici, advisories 7.24.x : https://newreleases.io/project/npm/undici-types/release/7.24.0 , https://patchstack.com/database/npm/npm/undici/vulnerability/npm-undici-vulnerable-to-tls-certificate-validation-bypass-via-dropped-connect-options-in-balancedpool
- Sources locales : `LICENSE`, `README.md`, `package.json`, `pnpm-lock.yaml`, `clawnify.json`, `manifest.json`, `agent.md`, `wrangler.toml`, `src/server/schema.sql`, `src/server/index.ts`, `src/server/equipment.ts`, `src/client/types.ts`, `src/client/components/job-detail.tsx`, `tests/*.test.mjs`, et les commits `d75805a`, `0147eaf`, `aacfc9c`, `e23c1d4`.

---

## Audit open source : polyglot-booking-agent et LunarAI-Plumbing

Contexte : SaaS commercial **fermé** « secrétaire téléphonique IA » pour artisans (plombiers/chauffagistes, France). Stack cible TypeScript/Node.js + PostgreSQL + fournisseur vocal hébergé (Vapi/Retell/ElevenLabs/LiveKit) appelant des outils du backend. Le backend est le seul centre de décision.

- Date de consultation des sources : **2026-11-06**
- Méthode : lecture seule du clone local (aucun script, install ni build lancé), `git log`, pages publiques GitHub/PyPI, bases d'avis de sécurité.
- Clone audité : `C:\dev\automatisation-artisant\research\polyglot-booking-agent` (HEAD `30de626`, 87 fichiers suivis, environ 5 200 lignes Python dans `src/`, `tests/` et `evals/`)

---

### Synthèse

| Point | Constat |
|---|---|
| Licence | **MIT réelle**, fichier `LICENSE` présent : « Copyright (c) 2026 Etienne TOVIMAFA ». Elle est cohérente avec `pyproject.toml` et le README. Elle est compatible avec un SaaS fermé. |
| Langage | **Python 3.11+**, pas TypeScript. Aucune réutilisation directe du code n'est possible dans notre stack, il faudrait le porter. |
| Maturité | Projet personnel. **1 auteur, 38 commits écrits en 2 jours (15 et 16/07/2026)**, v1.0.0, 1 étoile, aucune activité depuis. Les tests et la doc sont pourtant de bonne qualité. |
| Valeur pour nous | **Les patterns d'architecture**, plus que le code : le LLM converse mais ne décide jamais, l'outil `book` n'accepte qu'un `slot_id` réellement proposé, la qualification est obligatoire avant toute disponibilité, il y a une relecture juste avant l'écriture, les dates sont résolues par le harnais et un tag de langue est imposé. Le harnais d'évaluation agent contre agent est aussi un bon modèle. |
| Limites pour notre métier | Créneaux fixes de 15 min sur un seul agenda. Pas de durée par type d'intervention ni de temps de trajet, pas d'urgence ni de multi-artisan. CalDAV en basic auth, inadapté à Google Calendar, qui exige OAuth2. État de conversation en mémoire. Un bug de fuseau horaire (`datetime.now()` naïf). |
| Verdict global | **S'INSPIRER** (patterns, invariants, scénarios d'évaluation). Aucun code à RÉUTILISER tel quel. |
| LunarAI-Plumbing | Dépôt privé « not for redistribution », sans licence open source. La page GitHub redirige vers `Abdullah-1121/Voice-AI-Infrastructure-Backend`. **Référence fonctionnelle uniquement, IGNORER pour le code.** |

---

## PARTIE A : polyglot-booking-agent

### 1. Licence

#### 1.1 Fichier LICENSE réel
- `LICENSE` existe (commit initial `45d5d31`, « chore: bootstrap project (pyproject, MIT license, gitignore) »).
- Texte : licence **MIT standard**, sans modification. **Titulaire : Etienne TOVIMAFA. Année : 2026.**

#### 1.2 Métadonnées et README
| Source | Valeur |
|---|---|
| `pyproject.toml`, `license` | `{ file = "LICENSE" }` |
| `pyproject.toml`, classifier | `License :: OSI Approved :: MIT License` |
| `pyproject.toml`, `authors` | Etienne TOVIMAFA |
| README (badge et section License) | MIT, lien vers `LICENSE` |
| Page GitHub (barre latérale) | « MIT license » |

Les quatre sources concordent. L'annonce MIT est vérifiée.

#### 1.3 Conséquences pour un SaaS fermé
- La MIT autorise l'usage, la modification et l'usage commercial, y compris dans un code fermé. **Seule obligation :** conserver la notice de copyright et le texte de licence dans les « copies ou parties substantielles ». Si nous portons ou adaptons des portions substantielles en TypeScript, il faut ajouter la notice dans un fichier `THIRD_PARTY_NOTICES`.
- Si l'on s'inspire seulement des idées (architecture, invariants), aucune obligation : les idées ne sont pas protégées par le droit d'auteur. Ce sera vraisemblablement notre cas, puisque le portage Python vers TypeScript impose une réécriture.
- La licence n'offre aucune garantie. L'auteur est unique et identifié, il n'y a pas d'ambiguïté de propriété : pas de CLA, pas de contributeurs tiers.

#### 1.4 Dépendances copyleft (versions de `uv.lock`)
| Dépendance | Licence | Portée | Impact pour nous |
|---|---|---|---|
| `python-telegram-bot` 22.8 | **LGPL-3.0-only** ([PyPI](https://pypi.org/project/python-telegram-bot/)) | runtime, canal Telegram | Aucun : canal hors périmètre. Pour un SaaS non distribué, la LGPL ne s'applique qu'en cas de distribution. |
| `caldav` 3.2.1 | **Double licence GPL-3.0 / Apache-2.0**, au choix ([PyPI caldav](https://pypi.python.org/pypi/caldav)) | runtime | Choisir Apache-2.0. Sans objet si nous passons à l'API Google Calendar en Node. |
| `recurring-ical-events` (transitive via caldav) | LGPL-3.0+ (à vérifier) | runtime | Sans objet en Node. |
| `radicale` 3.7.6 | GPL-3.0 | **dev uniquement** (serveur CalDAV local) | Aucun en production. |
| `hypothesis` 6.156.6 | MPL-2.0 | dev uniquement | Aucun. |
| `certifi` | MPL-2.0 | transitive | Copyleft faible au niveau du fichier, sans effet ici. |

Aucune dépendance AGPL n'a été identifiée, alors que c'est la seule famille qui poserait problème pour un SaaS non distribué. Le reste est MIT, BSD ou Apache-2.0 : pydantic, openai, google-genai, livekit-agents ([Apache-2.0](https://pypi.org/project/livekit-agents/)), opik (Apache-2.0), litellm ([MIT](https://pypi.org/project/litellm/)). **Pour notre stack Node, ces dépendances ne seront de toute façon pas reprises.**

### 2. Stack et dépendances

#### 2.1 Stack
- **Python ≥ 3.11**, packaging `hatchling`, gestionnaire `uv` (`uv.lock`, 151 paquets). CI GitHub Actions sur 3.11 et 3.12 : ruff, mypy `--strict`, pytest.
- LLM : OpenAI `gpt-4o-mini` par défaut ou Gemini, derrière l'interface `LLMProvider`. Une clé Anthropic figure dans `.env.example`, sans adaptateur dans `src/agent/providers/`.
- STT : Deepgram nova-3 multilingue. TTS : Cartesia sonic-3.
- Temps réel : LiveKit Agents (WebRTC), auto-hébergé. **La téléphonie RTC (Twilio SIP) n'est pas implémentée** : elle figure en « perspective » dans le roadmap. Vapi a été retiré (commit `7778e29`).
- Agenda : **CalDAV** (Radicale en dev, iCloud et Google annoncés).
- Observabilité : Opik, optionnel, no-op sans configuration.
- **Pas de base de données** : l'agenda est le seul état.

#### 2.2 Dépendances principales (versions exactes verrouillées)
`pyproject.toml` ne déclare que des planchers (`>=`). Les versions ci-dessous viennent de `uv.lock`, figé vers le 15/07/2026.

| Paquet | Version verrouillée | Dernière version connue (2026-11-06) | Remarque |
|---|---|---|---|
| pydantic | 2.13.4 | non vérifiée | |
| pyyaml | 6.0.3 | non vérifiée | |
| caldav | 3.2.1 | non vérifiée | |
| icalendar | 7.2.0 | non vérifiée | |
| openai | 2.45.0 | non vérifiée | |
| google-genai | 2.11.0 | non vérifiée | |
| httpx | 0.28.1 | | |
| python-telegram-bot | 22.8 | 22.8 (12/06/2026) | à jour |
| livekit-agents (+ plugins) | 1.6.5 | **1.8.11** (05/11/2026) ; 2.0.0b1 en préversion | en retard de 2 mineures |
| opik | 2.1.30 | non vérifiée | tire **litellm** |
| litellm (transitive via opik) | 1.91.3 | **1.108.1** (05/11/2026) | voir sécurité |
| aiohttp (transitive) | 3.14.1 (07/06) | **3.14.5** (11/10) | correctifs de sécurité depuis, voir ci-dessous |
| urllib3 | 2.7.0 | non vérifiée | |
| requests | 2.34.2 | non vérifiée | |
| cryptography | 49.0.0 | non vérifiée | |
| radicale (dev) | 3.7.6 | non vérifiée | |
| pytest / hypothesis / ruff / mypy (dev) | 9.1.1 / 6.156.6 / 0.15.21 / 2.3.0 | | |

#### 2.3 Vulnérabilités connues (à confirmer avec `pip-audit` si le code devait tourner)
- **aiohttp 3.14.1** : un avis *High* du 25/07/2026 (« Out-of-bounds heap read in C HTTP response parser », DoS) et plusieurs avis *Low* ou *Moderate* du 07/10/2026 (épuisement de descripteurs en multipart, consommation mémoire et CPU non bornée, request smuggling via le parseur Python, portée des cookies). Ils sont tous postérieurs à 3.14.1. Les notes de version 3.14.2 à 3.14.4 contiennent les correctifs correspondants. **3.14.1 est très probablement affectée.** Sources : [avis aiohttp](https://github.com/aio-libs/aiohttp/security/advisories), [releases aiohttp](https://github.com/aio-libs/aiohttp/releases).
- **litellm 1.91.3** : les CVE critiques du premier semestre 2026 (CVE-2026-42271, au catalogue KEV de la CISA, CVE-2026-37004, CVE-2026-49468, CVE-2026-59822, CVE-2026-42208) sont corrigées en 1.83.7 ou 1.84.0, donc **non applicables à 1.91.3** ([AhnLab](https://asec.ahnlab.com/en/94063/), [GitLab Advisory](https://advisories.gitlab.com/pypi/litellm/CVE-2026-37004/), [SentinelOne](https://www.sentinelone.com/vulnerability-database/cve-2026-49468/)). Des avis plus récents existent, notamment GHSA-w4c7-34wj-hqm8 (critique, 27/10/2026), GHSA-7hp6-4w63-5g45 (critique, 30/09/2026) et des SSRF en août 2026 ([avis litellm](https://github.com/BerriAI/litellm/security/advisories)). Les plages de versions n'ont pas été lues. Ces avis visent surtout le **serveur proxy** LiteLLM, qu'Opik n'expose pas ici. Le risque est faible mais à vérifier.
- Le reste n'a pas été audité un par un. Le lock a environ 4 mois et devrait être mis à jour (`uv lock --upgrade`) avant tout usage. **Sans objet pour nous si nous ne reprenons pas le code Python.**

### 3. Maturité

| Critère | Constat |
|---|---|
| Dernier commit réel | `30de626`, **2026-07-16 09:07 +0100** (traductions FR de la doc). Aucun commit après le 16/07/2026, ce que confirme la page GitHub des commits. |
| Historique | **38 commits**. Le clone à profondeur 50 contient donc tout l'historique. Le premier commit date du 15/07/2026 à 08:22. **Tout le projet a été écrit en environ 25 h.** Commits conventionnels, très propres, typiques d'un développement assisté par IA. |
| Contributeurs | **1 seul** : Etienne TOVIMAFA (`phenixdark27@gmail.com`, compte GitHub `abiotov`). |
| Popularité | 1 étoile, 0 fork, 0 watcher. Aucune release GitHub publiée, bien que la version soit 1.0.0 dans `pyproject.toml`. Classifier « Development Status :: 3 - Alpha ». |
| Tests | **73 fonctions de test**, dont 5 *property-based* (Hypothesis, `tests/test_properties.py`) sur les invariants du moteur : créneaux toujours libres, dans les horaires, sans fragmentation évitable, déterminisme. Il y a aussi des tests d'intégration contre un vrai Radicale (`tests/test_calendar_adapter.py`) et des tests de l'agent avec un fournisseur simulé (`tests/test_agent.py`, `src/agent/providers/fake.py`). |
| Évaluations | Harnais agent contre agent (`evals/`) : 12 scénarios YAML, verdicts déterministes sur l'état final de l'agenda et la trace d'outils, juge LLM consultatif. Le README annonce 11 ou 12 sur 12. |
| Qualité | mypy strict, ruff, modèles pydantic `frozen`, exceptions typées, docstrings expliquant le « pourquoi ». Bonne qualité pour sa taille. |
| Documentation | README détaillé en EN et FR, `docs/architecture.md`, `docs/design-decisions.md` (10 décisions argumentées, avec les leçons des sessions réelles). Excellente pour un projet de cette taille. |
| Risque | Projet vitrine ou portfolio, sans communauté ni maintenance garantie. Aucun usage en production démontré. Téléphonie non implémentée. |

### 4. Architecture

#### 4.1 Vue d'ensemble
```
Canaux (CLI / Telegram / LiveKit WebRTC)
   -> BookingAgent (src/agent/loop.py)  boucle LLM + outils, au plus 8 tours d'outils
        -> BookingToolbox (src/agent/tools.py)  6 outils stricts, état par conversation
             -> rank_slots() (src/scheduling_engine/engine.py)  fonction pure
             -> CalDAVCalendar (src/calendar_adapter/adapter.py)  E/S + fuseau horaire
                  -> serveur CalDAV (seule source de vérité)
```
Le principe est explicite : *« the LLM converses, it never decides »*. C'est exactement notre principe « le backend est le seul centre de décision ».

#### 4.2 Vérification de disponibilité
- `CalDAVCalendar.busy_intervals(day)` lit tous les événements du jour : RDV, blocages manuels (catégorie `BLOCK`) et journées entières (congés).
- `rank_slots(day, busy, client_type, config)` découpe chaque plage d'ouverture en créneaux fixes (`slots.duration_minutes`, 15 min par défaut). Il élimine les créneaux occupés, hors horaires ou hors fenêtres autorisées pour le `client_type`. Il note ensuite les survivants par **compaction** : +10 pour un créneau juste avant un RDV, +8 pour un créneau juste après, 0 pour un créneau isolé. Le tri est déterministe (score décroissant, puis heure). Le détail du score (`score_breakdown`) est conservé pour l'explicabilité.
- `get_ranked_slots` (outil) :
  - refuse tant que `qualify` n'a pas été appelé ;
  - refuse les dates passées ;
  - distingue « fermé » et « complet » ;
  - filtre les créneaux déjà écoulés aujourd'hui ;
  - renvoie au plus 5 créneaux en rappelant le jour et le jour de semaine ;
  - fournit un `escalation_contact` si la journée est complète.

#### 4.3 Conflits et double réservation
1. **Liste blanche d'offre** : `book` et `reschedule` n'acceptent qu'un `slot_id` présent dans le **dernier** résultat de `get_ranked_slots` (`self._offered`). Le LLM ne peut ni inventer ni négocier un créneau.
2. **Relecture avant écriture** : `CalDAVCalendar.book()` relit les occupations du jour et lève `SlotTakenError` en cas de chevauchement, y compris partiel. L'outil renvoie alors une erreur JSON qui demande au LLM de reclasser et de reproposer. Le scénario d'évaluation `evals/scenarios/race_recovery.yaml` injecte une course en cours d'appel.
3. **Limites reconnues** : CalDAV n'a pas de transactions, donc une **course résiduelle** subsiste entre la relecture et l'écriture (documentée comme acceptable pour un seul cabinet). Il n'y a **ni verrou, ni réservation provisoire, ni contrainte d'unicité**. Pour nous, il faudra une contrainte d'exclusion PostgreSQL (`EXCLUDE USING gist` sur `tstzrange` par artisan) ou un verrou consultatif, plus une relecture de Google Calendar via freeBusy avant `events.insert`.
4. **Propriété des événements** : l'agent marque ses événements (`CATEGORIES: POLYGLOT-AGENT`, téléphone dans `X-POLYGLOT-PHONE`) et refuse de modifier ou supprimer les autres (`NotAgentEventError`). Les saisies manuelles du praticien sont prioritaires. **C'est une bonne idée à reprendre** (avec `extendedProperties.private` dans l'API Google Calendar).
5. **Défauts relevés** :
   - `reschedule()` crée le nouveau RDV puis supprime l'ancien, sans atomicité : un échec de suppression laisse un doublon.
   - `cancel` et `reschedule` agissent sur un `booking_uid` sans revérifier qu'il appartient au téléphone de l'appelant.
   - `find_bookings` accepte n'importe quel numéro **dicté**, si bien qu'on peut consulter les RDV d'un tiers (point RGPD). En téléphonie, il faut utiliser le numéro appelant (caller ID) et lier la propriété côté backend.
   - La recherche d'un événement par UID parcourt tout l'agenda (O(n)).
   - L'expansion des événements récurrents (RRULE) n'est pas explicitement demandée dans `search()`. Je ne l'ai pas vérifié sans exécution. Un risque d'ignorer des événements récurrents du praticien existe selon la version de caldav.

#### 4.4 Fuseaux horaires
- Choix de conception (décision 6) : le moteur travaille en **heure locale naïve** du cabinet et l'adaptateur fait toutes les conversions (`ZoneInfo(practice.timezone)`, `_to_local()`, écriture `DTSTART` avec tz). Le principe est sain.
- **Bug** : `BookingToolbox._now()` renvoie `datetime.now()` et la boucle utilise `date.today()`. C'est l'heure **du serveur**, pas celle du cabinet. Sur un serveur en UTC avec un cabinet en `Europe/Paris`, le filtre des créneaux écoulés et la référence de dates sont décalés de 1 à 2 h, voire d'un jour autour de minuit.
- Les heures ambiguës ou inexistantes du changement d'heure (fold) ne sont pas traitées. C'est un impact mineur avec des créneaux de jour.
- **Résolution des dates** : le harnais injecte dans le prompt les 14 prochains jours avec leur jour de semaine et leur statut ouvert ou fermé (`date_reference()`), et chaque réponse d'outil rappelle le jour. Ce correctif est né d'un cas réel : « mercredi prochain » avait été résolu en week-end. **À reprendre.**

#### 4.5 Confirmation
- Uniquement conversationnelle, via le prompt. L'agent relit le nom et le téléphone ensemble, attend un « oui », appelle `book`, puis répète le jour, l'heure et le nom.
- Garde-fou côté code : `book` refuse un nom de moins de 2 caractères ou un téléphone de moins de 6 chiffres.
- **Pas de confirmation sortante** (SMS ou e-mail) ni d'écriture en CRM ou en base. Le scénario `garbled_identity.yaml` reste le point faible connu : le nom mal transcrit est parfois réservé.

#### 4.6 Appel des outils par l'agent
- Schémas JSON stricts (`_strict_object` : toutes les propriétés requises, `additionalProperties: false`, `strict: true` côté OpenAI). Les enums `client_type` et `visit_type` sont générés depuis la configuration.
- 6 outils : `qualify`, `get_ranked_slots`, `book`, `find_bookings`, `reschedule`, `cancel`. **Toutes les réponses sont en JSON, erreurs comprises**, avec un message qui dit au LLM quoi faire ensuite.
- La boucle (`src/agent/loop.py`) appelle le fournisseur sans état avec tout l'historique, exécute les outils et s'arrête au premier message texte. Au-delà de 8 tours d'outils, elle renvoie une réponse de repli polie. Elle émet aussi des événements `ToolRound`, dont le canal vocal se sert pour dire une phrase d'attente (« Un instant, je consulte le planning »).
- **Canal LiveKit** (`src/channels/livekit_agent.py`) : la méthode `llm_node` est surchargée pour que LiveKit ne serve que de « corps » (VAD, STT, interruption, TTS) et que le cerveau reste `BookingAgent`. Il y a un « un seul cerveau » pour tous les canaux.
- **Écart avec notre cible** : chez nous, c'est le fournisseur vocal hébergé qui pilote le LLM et appelle nos outils par webhook HTTP, de façon **sans état**. Il faudra persister l'équivalent de `_offered`, `_client_type` et des données de qualification dans PostgreSQL, indexés par `call_id`. Le contrôle « slot proposé uniquement » reste transposable tel quel.

#### 4.7 Prompts multilingues
- `src/agent/prompts.py` contient **un seul prompt système en anglais**. Il impose de répondre dans la langue du dernier message et déclare le tag `[lang=xx]` faisant autorité. Il fixe un protocole en 6 étapes (besoin, qualification, disponibilités, au plus 2 créneaux proposés à la fois, relecture de l'identité, réservation et confirmation) et des règles dures :
  - ne jamais promettre une action (« act, never promise ») ;
  - épeler les noms ;
  - lire les numéros chiffre par chiffre ;
  - donner à voix haute le numéro d'escalade ;
  - ne jamais renvoyer l'appelant vers « le cabinet » ;
  - ne jamais révéler les identifiants ;
  - garder des réponses courtes, sans markdown.
- La détection de langue (`src/speech/langdetect.py`) repose sur des mots-marqueurs FR et EN et sur les diacritiques. En cas d'ambiguïté, elle conserve la langue précédente. Le filtre `mostly_latin()` rejette les transcriptions hallucinées en alphabet non latin.
- Le multilinguisme repose sur le tag injecté par le canal. Le prompt seul avait échoué en conditions réelles (décision 7).
- **Pour nous (français d'abord)** : le changement de langue en cours d'appel n'est pas prioritaire. Les règles d'écriture du prompt et les garde-fous anti-hallucination de STT sont en revanche directement utiles.

#### 4.8 Modules utiles (chemins)
| Chemin | Intérêt pour nous |
|---|---|
| `src/agent/tools.py` | **Principal** : invariants (qualification obligatoire, liste blanche de `slot_id`, validation d'identité, erreurs JSON actionnables, rappel du jour, `date_reference`). |
| `src/scheduling_engine/engine.py`, `models.py` | Algorithme de compaction et modèle de configuration (horaires, fenêtres par catégorie, escalade). Moins de 120 lignes. |
| `src/calendar_adapter/adapter.py`, `errors.py` | Relecture avant écriture, marquage et propriété des événements, `phones_match()` (comparaison tolérante des numéros). |
| `src/agent/prompts.py` | Structure du prompt de réceptionniste téléphonique. |
| `src/agent/loop.py` | Boucle d'outils bornée et événements de progression pour la phrase d'attente. |
| `src/speech/langdetect.py` | Garde-fou `mostly_latin` (transcriptions hallucinées). |
| `evals/` (`runner.py`, `checks.py`, `judge.py`, `persona.py`, `scenarios/*.yaml`) | **Très utile** : méthode d'évaluation agent contre agent avec verdicts déterministes sur l'état final. Scénarios à transposer : fuite urgente, chaudière en panne, journée complète avec escalade vers un partenaire, nom mal transcrit, course sur un créneau. |
| `docs/design-decisions.md` | Retours d'expérience de sessions réelles : latences STT, micros Bluetooth, silences pendant les appels d'outils, identités mal transcrites. |
| `config/practice.example.yaml` | Modèle de configuration métier déclarative. |

### 5. Verdict par brique

| Brique | Verdict | Justification |
|---|---|---|
| Principe « le LLM converse, le moteur décide » et frontière par outils stricts | **S'INSPIRER** (fortement) | Identique à notre exigence. Le motif d'architecture est à reproduire en TypeScript (zod ou JSON Schema strict). |
| Invariants de `tools.py` (qualification avant disponibilité, liste blanche de `slot_id`, validation d'identité, erreurs JSON qui disent quoi faire, rappel du jour) | **S'INSPIRER** (à transposer quasi 1:1) | Logique simple et éprouvée en évaluation. À porter côté webhook, avec un état persistant par `call_id` en PostgreSQL. |
| Moteur `rank_slots` (compaction) | **S'INSPIRER** seulement | L'idée de la notation explicable est bonne. Le modèle ne colle pas aux artisans : créneaux fixes de 15 min, un seul agenda. Il nous faut des durées par type d'intervention, des temps de trajet, une zone géographique et une priorité d'urgence. Le moteur est à réécrire. |
| Adaptateur CalDAV | **IGNORER** (code) / S'INSPIRER (idées) | Basic auth inadapté à Google, qui exige OAuth2 pour CalDAV et fournit une API REST plus adaptée (`freeBusy`, `events.insert`, `extendedProperties`). Les idées de relecture avant écriture et de propriété des événements sont à reprendre. |
| Gestion des conflits | **S'INSPIRER**, à renforcer | Relecture avant écriture et nouvelle proposition après `SlotTakenError` : oui. Il faut ajouter un verrou ou une contrainte d'exclusion PostgreSQL, une réservation provisoire avec TTL et une replanification atomique. |
| Fuseaux horaires | **S'INSPIRER** (principe) | Principe sain (conversion à la frontière), mais bug `datetime.now()` naïf. Chez nous : `Europe/Paris` explicite et `timestamptz` partout. |
| `date_reference` (dates résolues par le harnais) | **S'INSPIRER** (à reprendre) | Correctif peu coûteux qui supprime une classe d'erreurs LLM, à injecter dans le prompt du fournisseur vocal. |
| Prompt système (`prompts.py`) | **S'INSPIRER** | Bonnes règles téléphoniques à réécrire en français et à spécialiser pour la plomberie et le chauffage : questions de qualification, consignes de sécurité (couper l'eau ou le gaz), urgences. |
| Changement de langue (`[lang=xx]`, `langdetect`) | **IGNORER** (pour le MVP) / s'inspirer de `mostly_latin` | Notre cible est francophone. Le multilinguisme est délégué au fournisseur vocal. |
| Boucle agent et adaptateurs LLM (`loop.py`, `providers/`) | **IGNORER** | Chez nous, le fournisseur hébergé (Vapi, Retell…) orchestre le LLM. On peut seulement retenir l'idée de la phrase d'attente pendant les outils (fonctions « async » ou messages de requête côté Vapi et Retell). |
| Canaux LiveKit et Telegram | **IGNORER** | Hors cible (pas de RTC implémenté). Telegram est sous LGPL. Utile seulement si nous choisissons LiveKit auto-hébergé, comme exemple de surcharge de `llm_node`. |
| Speech (Deepgram, Cartesia) | **IGNORER** | Géré par le fournisseur vocal hébergé. |
| Observabilité Opik | **IGNORER** | Choix d'outillage à faire séparément. Tire litellm, une surface de vulnérabilités. |
| Harnais d'évaluation (`evals/`) | **S'INSPIRER** (fortement) | Méthode clé pour un produit vocal : patients ou clients simulés par LLM, injection de course, verdicts déterministes sur l'état final et la trace d'outils, juge non bloquant. À reconstruire en TS avec des scénarios d'artisans. |
| `phones_match()` | **S'INSPIRER** | À remplacer par `libphonenumber-js` (normalisation E.164 FR). L'idée de comparer les numéros en formats local et international reste valable. |
| `docs/design-decisions.md` | **S'INSPIRER** (lecture recommandée) | Leçons terrain réutilisables : latence, silences, identités mal transcrites. |

---

## PARTIE B : LunarAI-Plumbing (référence fonctionnelle uniquement)

> Consigne respectée : **dépôt non cloné, code source non lu ni reproduit.** Seule la page publique (description, README affiché, topics) a été consultée par WebFetch. Ce qui suit est une reformulation.

### Identification
- URL demandée : https://github.com/Abdullah-1121/LunarAI-Plumbing. GitHub **redirige** vers `Abdullah-1121/Voice-AI-Infrastructure-Backend`, ce qui indique un renommage probable. Le README s'intitule toujours « LunarAI Plumbing ».
- 18 commits sur `main`, réalisés les 1er et 2 juillet 2026. Les auteurs affichés sont Abdullah-1121 et « claude » en co-auteur. 0 étoile, 0 fork.
- Topics : ai-receptionist, airtable, calcom, fastapi, retell-ai, sms-automation, voice-ai.

### Statut de licence affiché
- **Aucune licence open source** dans la barre latérale. Le README indique que c'est un projet privé, non destiné à la redistribution.
- Juridiquement, l'absence de licence signifie que tous les droits sont réservés : aucune réutilisation du code n'est autorisée.

### Ce que décrit le README (reformulé)
**Positionnement** : backend de réceptionniste IA pour une entreprise de plomberie. Il expose des outils à une plateforme vocale (Vapi, Retell cité dans les topics), gère la prise de RDV, un CRM, des SMS de suivi, le tri des appels et un tableau de bord d'exploitation.

**Types d'appels et scénarios (tri en 3 niveaux)** :
| Niveau | Traitement annoncé |
|---|---|
| Urgence critique | Transfert en direct vers le plombier d'astreinte et SMS d'alerte urgent. |
| Urgent | RDV le jour même, sur le prochain créneau libre. |
| Standard | RDV à l'heure préférée du client. |

Le README ne détaille pas les critères concrets : fuite, dégât des eaux, gaz, absence d'eau chaude, canalisation bouchée ne sont pas cités. Il mentionne seulement un module de classification d'urgence. Le hors horaires n'est pas évoqué.

**Fonctionnalités annoncées** :
- Réponse aux appels par IA et tri de la demande.
- Outils vocaux : vérifier une disponibilité, réserver, consulter, annuler et déplacer un RDV, transférer en direct, envoyer un SMS urgent.
- Enregistrement des fiches dans un CRM (Airtable).
- SMS de confirmation (Twilio).
- Journal du cycle de vie des appels via webhook (début et fin d'appel, vérification de signature optionnelle), avec transcription consultable.
- Tableau de bord d'administration : appels, RDV, journaux SMS, paramètres. Il affiche des données fictives tant que les identifiants ne sont pas configurés.
- Configuration de la zone desservie par préfixes de code postal.

**Stack annoncée** : FastAPI (Python 3.10+), Vapi, API Cal.com v2, Airtable, Twilio, front HTML/CSS/JS, Docker, déploiement sur Railway, Render ou un VPS.

**Reste à faire, d'après le README** : PostgreSQL et migrations, configuration multi-clients, rafraîchissement OAuth Jobber, SMS d'avis post-intervention planifiés, limitation de débit, **authentification des endpoints**. Ces points confirment un prototype non prêt pour la production.

### Conclusion Partie B
- **Code : IGNORER.** Licence privée, redistribution interdite. Prototype de 2 jours sans authentification des endpoints. Stack Python, Airtable et Cal.com différente de la nôtre.
- **Référence fonctionnelle uniquement**, pour vérifier que notre périmètre couvre au moins :
  - un tri en 3 niveaux d'urgence avec transfert vers l'astreinte ;
  - les opérations de RDV (réserver, consulter, annuler, déplacer) ;
  - une confirmation par SMS ;
  - un journal des appels et des transcriptions ;
  - une zone desservie par code postal ;
  - un tableau de bord.

  Notre différenciation à prévoir : critères d'urgence métier explicites, recherche d'un artisan partenaire en cas d'indisponibilité, multi-tenant et PostgreSQL dès le départ, endpoints authentifiés.

---

### Sources (consultées le 2026-11-06)
- Dépôt local : `C:\dev\automatisation-artisant\research\polyglot-booking-agent` (`LICENSE`, `pyproject.toml`, `uv.lock`, `README.md`, `docs/`, `src/`, `tests/`, `evals/`, `git log`)
- https://github.com/abiotov/polyglot-booking-agent (licence MIT, 1 étoile, 38 commits, topics)
- https://github.com/abiotov/polyglot-booking-agent/commits/main (dernier commit 16/07/2026)
- https://github.com/Abdullah-1121/LunarAI-Plumbing, redirigé vers https://github.com/Abdullah-1121/Voice-AI-Infrastructure-Backend (README, topics, licence)
- https://github.com/Abdullah-1121/Voice-AI-Infrastructure-Backend/commits/main (commits du 01 au 02/07/2026)
- https://pypi.org/project/python-telegram-bot/ (LGPL-3.0-only, 22.8)
- https://pypi.python.org/pypi/caldav (double licence GPL-3.0 / Apache-2.0)
- https://pypi.org/project/livekit-agents/ (Apache-2.0, 1.8.11)
- https://pypi.org/project/litellm/ (MIT, 1.108.1)
- https://github.com/aio-libs/aiohttp/security/advisories et https://github.com/aio-libs/aiohttp/releases
- https://github.com/BerriAI/litellm/security/advisories
- https://asec.ahnlab.com/en/94063/ (CVE-2026-42271, litellm)
- https://advisories.gitlab.com/pypi/litellm/CVE-2026-37004/
- https://www.sentinelone.com/vulnerability-database/cve-2026-49468/
- https://developers.google.com/calendar/caldav/v2/guide (CalDAV Google : OAuth2 requis ; non consultée dans cette session, d'après mes connaissances préalables, à vérifier)

---
