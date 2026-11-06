# Comparatif des fournisseurs : agent vocal et téléphonie

> Recherche web du **2026-11-06**. Toutes les sources (URL) sont datées dans les annexes : annexe A pour la voix (52 sources), annexe B pour la téléphonie. Les prix sont **hors taxes** et changent souvent : à revérifier dans la console du fournisseur le jour de la souscription.
> Taux de change : **1 € = 1,1165 $** (taux de référence BCE du 06/11/2026). L'annexe A utilise un taux approché de 1,15 $ ; les montants en euros de la synthèse et de [COUTS_ET_RENTABILITE.md](COUTS_ET_RENTABILITE.md) sont recalculés au taux BCE.
> En cas d'écart entre les annexes, **la synthèse fait foi**. Par exemple, l'annexe A indique qu'un K-bis est exigé par Twilio, alors que l'annexe B (plus détaillée) montre qu'un particulier peut obtenir un numéro avec une pièce d'identité et une adresse en France. Les estimations détaillées sont dans [COUTS_ET_RENTABILITE.md](COUTS_ET_RENTABILITE.md).

## 1. Agent vocal

| Critère | **ElevenLabs Agents** | **Retell AI** | Vapi | LiveKit Agents + Cloud |
|---|---|---|---|---|
| Prix | 0,08 $/min tout compris (STT + TTS + orchestration) + LLM au prix coûtant ; plan Creator à 22 $/mois (275 min, 10 appels simultanés) | 0,055 $/min + LLM (GPT-5 mini à 0,008 $) + TTS (à partir de 0,015 $) ; sans abonnement ; 20 appels simultanés inclus | 0,05 $/min + STT + LLM + TTS facturés à part ; Core à 29 $/mois pour la non-rétention | 0,01 $/min de session + inférence (≈ 0,022 $/min au total) ; forfait Ship ≥ 50 $/mois indispensable en production |
| Coût d'un appel de 3 min (téléphonie comprise) | ≈ 0,28 $ | ≈ 0,28 $ | ≈ 0,29 $ | ≈ 0,11 $ + part du forfait |
| Français | Voix ElevenLabs (référence du marché) ; STT maison | Selon le STT choisi (Azure, Deepgram…) ; instabilités signalées avec Soniox en fr-FR | Selon le STT et le TTS choisis | Selon les plugins |
| Latence (annoncée / tierce) | « Faible », ≈ 700–900 ms (tiers) | ≈ 600 ms annoncé, 700–900 ms (tiers) | < 500 ms annoncé, 800–1 400 ms (tiers) | Dépend des modèles |
| Numéro français | Import **natif** Twilio (SID + jeton) ou SIP | SIP ou import | Import Twilio | SIP BYO |
| Outils vers notre backend | Webhooks (secret Bearer, OAuth) ; `pre_tool_speech` ; webhook post-appel signé HMAC | **HMAC `X-Retell-Signature`**, IP fixe, nouvelles tentatives, timeout réglable | HMAC, Bearer ; timeout réglable uniquement par l'API | Code libre |
| Transfert vers l'artisan | Conférence Twilio avec message à l'artisan | Froid et chaud | Chaud limité à Twilio, peu fiable selon des utilisateurs | Froid et chaud |
| RGPD | DPA public, **certifié EU-US DPF**, rétention réglable jusqu'à 0 ; données aux **États-Unis** (UE en Enterprise) | DPA + CCT, rétention de 0 jour à 2 ans ; **aucun service dans l'UE** | Région UE seulement en offre Premier (sur devis) ; pas de DPF | **Région UE (Francfort) en libre-service** |
| Débutant | **Très simple** (no-code, workflows visuels) | Simple | Moyen (API-first) | Difficile (worker à coder et opérer) |

**Recommandation : ElevenLabs Agents pour la démo et le pilote, Retell AI en plan B, LiveKit en V2** (exigence de traitement dans l'UE, ou volume supérieur à environ 2 000 min/mois). **Vapi écarté.** Le choix définitif se fait après 30 appels-tests en français sur ElevenLabs et Retell ([ADR 0002](decisions/0002-fournisseur-vocal.md)).

## 2. Téléphonie et SMS

| Critère | **Twilio** | Zadarma | OVHcloud Telecom | Telnyx | Plivo |
|---|---|---|---|---|---|
| Numéro 04 | **1,35 $/mois** | 4 €/mois (2 € avec engagement annuel) | 1 €/mois + trunk à 4 €/canal (+ 9,99 € d'installation) | « à partir de 1 $ », 04 non listé | — |
| Entrant | 0,010 $/min (0,006 $ en Elastic SIP) | Gratuit | Inclus | Non publié | **Pas d'entrant FR** |
| Transfert vers mobile FR | 0,0404 $/min (origine EEE) | 0,027–0,033 €/min | Non affiché | Non publié | — |
| SMS vers la France | 0,0798 $ (sender alphanumérique gratuit) | Non trouvé | 0,06 € | Non publié | 0,066–0,079 $ |
| Compatibilité agent vocal | **Import natif** ElevenLabs, Vapi, Retell ; LiveKit | Guide Vapi officiel ; échecs en entrant signalés | **SIP REGISTER obligatoire** → incompatible en direct, SBC nécessaire | Guides Vapi, Retell, LiveKit | — |
| Justificatifs | Particulier : pièce d'identité + adresse en France. Entreprise : K-bis | Pièce d'identité + adresse, ou immatriculation | SIRET probablement (non vérifié) | Présence physique en France | — |
| Délai | 48 h à 3 jours (non officiel) | Immédiat après vérification | Non trouvé | Non précisé | — |

**Recommandation : Twilio** pour la démo et le pilote (intégration native avec ElevenLabs, documentation, tarifs EEE corrects). **Plan B : Zadarma**, puis OVHcloud derrière un SBC. Pour les SMS : **sender alphanumérique Twilio**, strictement transactionnel. Une alternative française (OVH SMS à 0,06 €, Brevo à ~0,045 €, non vérifié) est à étudier si la facture SMS grossit ([ADR 0003](decisions/0003-telephonie.md)).

## 3. Obtenir un numéro français : ce qu'il faut savoir

1. **Règle ARCEP depuis le 1ᵉʳ janvier 2023** : un numéro 01 à 05 est utilisable partout en métropole, sans contrainte d'implantation. Un 04 (Sud-Est) convient pour la Savoie. Certains fournisseurs peuvent encore imposer leurs propres règles.
2. **Twilio « Regulatory Bundle »** :
   - **Particulier** : pièce d'identité + justificatif d'adresse **en France** (pas de boîte postale). Le fondateur peut donc obtenir un 04 **à son nom, sans société**, pour la démo et les tests.
   - **Entreprise** : extrait **K-bis** + représentant légal + SIREN.
   - Délai : 48 h à 3 jours ouvrés (non officiel).
3. **Le titulaire d'un numéro doit être son utilisateur final** : la sous-allocation des numéros géographiques est interdite depuis 2023 (source tierce, non vérifiée sur le texte ARCEP). Pour le pilote, il faut donc **un bundle au nom de chaque artisan**. ⚖️ **Avis juriste / support Twilio** pour le modèle SaaS (profil ISV / revendeur).
4. **Piège artisans** : beaucoup d'artisans n'ont pas de K-bis mais un **extrait RNE** (INPI, depuis 2023). On ne sait pas encore si Twilio l'accepte : à tester avec le premier artisan pilote.
5. Les **04 sont des numéros voix seule** (pas de SMS). Les **06/07 interdisent l'A2P** (messages automatisés). Les SMS partent donc d'un **identifiant alphanumérique** (11 caractères max, sans réponse possible).
6. SMS : strictement **transactionnels**. La loi du 30/06/2025 interdit la prospection par SMS pour la rénovation énergétique, ce qui concerne des artisans du bâtiment. Les SMS transactionnels ne sont pas soumis aux horaires de la prospection. Éviter les accents et les emojis (passage en Unicode, donc 2 segments facturés) ou les budgéter.
7. Stock de numéros **04 50 / 04 79** (Annecy, Chambéry) chez Twilio : non vérifiable sans compte. Un 04 d'une autre zone reste légal (point 1).

## 4. Garder le numéro de l'artisan : le renvoi d'appel conditionnel

L'artisan **garde son numéro** et programme sur son mobile un renvoi vers le 04 de l'assistant :

| Condition | Activer | Annuler | Vérifier |
|---|---|---|---|
| Occupé | `**67*NUMERO#` | `##67#` | `*#67#` |
| Non-réponse (délai de 5 à 30 s) | `**61*NUMERO**20#` | `##61#` | `*#61#` |
| Injoignable | `**62*NUMERO#` | `##62#` | `*#62#` |
| Les trois | `**004*NUMERO#` | `##004#` | — |

- Le 2ᵉ tronçon (mobile de l'artisan → 04) est **facturé à l'artisan** selon son forfait (souvent inclus vers les fixes, à vérifier chez Orange, SFR, Bouygues et Free).
- Activer un renvoi manuel peut désactiver la messagerie vocale (Orange).
- ⚠️ **Risque de boucle** : si l'agent transfère vers le mobile de l'artisan et qu'il ne répond pas, le renvoi ramène l'appel à l'agent. Parades : transfert « chaud » avec délai court et retour à l'agent ; détection d'un appel entrant provenant du 04 lui-même ; transfert vers un 2ᵉ numéro ; ou, au MVP, **privilégier le SMS d'alerte et le rappel par l'artisan**. À tester en Phase 1 (tâche 1.10).

## 5. Démo sans société

1. **Appel web** (navigateur) depuis la console ElevenLabs ou Retell : gratuit, sans démarche. Idéal pour une première démo.
2. **Numéro Twilio 04 au nom du fondateur** (bundle « Particulier », 1,35 $/mois) pour montrer le vrai renvoi depuis le mobile d'un artisan test. Compte Twilio **payant** requis : le compte d'essai interdit le sender alphanumérique et n'appelle que des numéros vérifiés.
3. À éviter : les numéros US gratuits. Un renvoi vers un +1 est facturé en international à l'artisan.

## 6. Points non vérifiés (à lever avant le pilote)

- Acceptation de l'extrait RNE par Twilio ; stock de 04 50 / 04 79.
- Coût du renvoi d'appel chez chaque opérateur mobile.
- Localisation précise des données chez Twilio et ElevenLabs ; timeout des server tools ElevenLabs.
- Qualité réelle du français et latence : **aucun banc de test indépendant** trouvé → nos 30 appels-tests.
- Effet de la décision ARCEP 2025-2215 (anti-usurpation de numéro) sur le numéro présenté lors d'un transfert.

---

# Annexes — rapports détaillés

## Annexe A — Agents vocaux (Vapi, Retell, ElevenLabs, LiveKit)


**Comparatif Vapi, Retell AI, ElevenLabs Agents et LiveKit Agents (+ LiveKit Cloud)**

- Date de la recherche et de consultation de toutes les sources : **2026-11-06**
- Contexte : appels entrants sur un numéro français, agent en français, outils HTTP vers un backend TypeScript (disponibilité, réservation, partenaire, transfert vers l'artisan, prise de message). Fondateur débutant, budget de 50 à 150 €/mois, données d'appelants français (RGPD).
- Convention : chaque affirmation renvoie à une source `[Sx]`, listée en fin de document avec son URL. Toutes ont été consultées le 2026-11-06. **⚠️ NV** signale ce qui n'a pas pu être vérifié sur une source officielle.
- Les prix sont en dollars US, sauf mention contraire. Les prix changent souvent : à revérifier le jour de la souscription.

---

### 0. Synthèse en une page

| Critère | Vapi | Retell AI | ElevenLabs Agents | LiveKit (Agents + Cloud) |
|---|---|---|---|---|
| Prix plateforme | 0,05 $/min, plus STT, LLM et TTS facturés à part [S1] | 0,055 $/min (« voice engine »), plus LLM et TTS à part [S2] | **Prix tout compris de 0,08 $/min** (STT + TTS + orchestration), seul le LLM est facturé en plus [S3] | 0,01 $/min de session agent, avec 1 000 min (Build) ou 5 000 min (Ship) incluses ; inférence à l'usage [S4][S5] |
| Abonnement | 0 $ (pay-as-you-go). Core à 29 $/mois pour la ZDR et 30 jours de rétention [S1] | 0 $ [S2] | Creator à 22 $/mois (275 min), Pro à 99 $/mois (1 238 min) [S3] | Build gratuit (démarrage à froid de 10 à 20 s) ; Ship à partir de 50 $/mois [S4][S30] |
| Coût estimé d'un appel de 3 min avec téléphonie FR (§7) | ≈ 0,29 $ | ≈ 0,28 $ | ≈ 0,28 $ | ≈ 0,11 $ de variable (+ forfait de 50 $) |
| Mois à 100 appels de 3 min, avec téléphonie (§7) | ≈ 30 $ (≈ 59 $ avec Core) | ≈ 29 $ | ≈ 29 $ | ≈ 57 $ (Ship) |
| Numéro français fourni ? | Non : US/CA uniquement, import Twilio [S12] | Non : US/CA uniquement, import ou SIP [S13] | Non : import Twilio natif ou SIP [S16][S17] | Non : US uniquement, SIP BYO [S18] |
| Région UE en libre-service | **Non** : région UE réservée au pack Premier (sur devis) [S9] | **Non** : « pas de services opérés dans l'UE » [S20] | Non : résidence UE réservée à l'offre Enterprise [S22] | **Oui** : région de données UE (Francfort), agents en `eu-central`, inférence épinglée UE [S25] |
| DPA et transferts | SCC mentionnées ; DPA à demander ; pas de certification DPF (demande ouverte) [S10][S11] | DPA auto-signable avec SCC, gratuit [S20] | DPA public + **certification DPF** [S23][S24] | DPA en click-through avec SCC [S25] |
| Facilité pour un débutant | Moyenne : beaucoup de réglages, orienté développeurs | **Bonne** : dashboard complet | **Très bonne** : dashboard et workflows visuels | Faible : code Python ou Node.js nécessaire |
| Qualité du français | Selon le STT et le TTS choisis | Selon le STT et le TTS choisis | Voix ElevenLabs (référence du marché, ⚠️ NV en français par un banc de test) | Selon les plugins choisis |

**Recommandation (détail au §9) : ElevenLabs Agents pour le MVP et le pilote, Retell AI en plan B, LiveKit comme trajectoire V2** si l'hébergement UE devient une exigence contractuelle ou si le volume justifie de coder.

---

### 1. Vapi

#### 1.1 Prix

| Poste | Montant | Source |
|---|---|---|
| Frais d'hébergement Vapi | **0,05 $/min** | [S1] |
| STT Deepgram (exemple du calculateur) | 0,0095 à 0,0099 $/min | [S1] |
| LLM OpenAI (exemple du calculateur) | 0,0077 à 0,0452 $/min selon le modèle | [S1] |
| TTS ElevenLabs (exemple du calculateur) | 0,0146 à 0,0238 $/min | [S1] |
| Refacturation des modèles | « au coût fournisseur, sans marge » | [S1] |
| Téléphonie Vapi, SIP ou WebSockets | 0 $ | [S1] |
| Twilio (facturé par Twilio) | 0,008 $/min en entrant (tarif US affiché), 0,014 $/min en sortant | [S1] |
| Telnyx / Vonage | 0,0055 $/min / 0,00814 $/min | [S1] |
| Pack gratuit | 5 $ de crédits, 1 numéro, **4 appels simultanés**, 14 jours de rétention | [S1] |
| Pack Core | **29 $/mois** : 10 appels simultanés, 5 numéros, 30 jours de rétention, **ZDR incluse** | [S1] |
| Pack Pro | 10 % des frais d'hébergement, minimum 999 $/mois | [S1] |
| Pack Premier | Sur devis : SIP dédié, SSO, SLA de 99,9 % (et **région UE**, voir §1.6) | [S1][S9] |
| Options | HIPAA à 2 000 $/mois ; ligne de concurrence supplémentaire à 10 $/mois | [S1] |

#### 1.2 Français

- Le français dépend du transcripteur et de la voix choisis. Vapi propose Deepgram et ElevenLabs, entre autres [S1].
- Deepgram Nova-3 prend en charge le français en monolingue et en streaming. Deepgram annonce une amélioration relative du WER de 14,26 % en streaming par rapport à Nova-2 [S26].
- Retour utilisateur sur le support Vapi : Nova-3 transcrit parfois dans la mauvaise langue en cours d'appel [S27]. C'est anecdotique ; forcer `language=fr` plutôt que le multilingue limite ce risque (⚠️ NV).

#### 1.3 Latence

- Vapi annonce « sub-500ms latency » et une latence moyenne inférieure à 500 ms [S28].
- Mesures tierces non officielles : de 800 à 1 400 ms selon les fournisseurs [S29]. Aucun banc de test en français trouvé (⚠️ NV).

#### 1.4 Téléphonie

- Les numéros gratuits Vapi sont US uniquement et ne reçoivent que des appels entrants. Pour la France, il faut acheter le numéro chez Twilio, Telnyx ou DIDWW, puis l'importer [S12].
- Le support Vapi confirme que seuls des numéros US et CA s'achètent directement chez Vapi [S12].
- **Transfert** [S14] :
  - Le transfert à froid (« blind ») est le mode par défaut.
  - Les modes à chaud avec message ou résumé sont **réservés à Twilio**.
  - Un transfert à chaud « assistant-based » expérimental existe.
  - Des utilisateurs signalent des transferts à chaud qui se font finalement à froid [S14].

#### 1.5 Outils (function calling) et webhooks

- **Format** [S6] :
  - Vapi envoie `message.type = "tool-calls"` avec une `toolCallList` (champs `id`, `function.name`, `function.arguments`).
  - Le backend répond toujours en **HTTP 200** avec `results: [{toolCallId, result | error}]`, sous forme de chaînes « plates ».
- **Timeout** : `timeoutSeconds` vaut 20 s par défaut, de 1 à 300 s. Il n'y a pas de nouvelle tentative et le réglage ne se fait que par l'API, pas dans le dashboard [S8].
- **Authentification** [S7] :
  - Credentials Bearer (en-tête configurable, dont l'ancien `X-Vapi-Secret`).
  - OAuth2 client-credentials.
  - **Signature HMAC** (clé, algorithme SHA256, en-tête de signature et horodatage anti-rejeu).
  - Piège : pour les organisations créées depuis le 2026-09-23, aucune credential n'est envoyée si l'URL vient d'un assistant défini inline dans l'appel API [S7].
- **Messages d'attente** : « Request Start », « Request Delayed », « Request Complete » et « Request Failed » sont configurables. Un mode asynchrone existe [S6].

#### 1.6 RGPD et sécurité

- **Région UE** : `api.eu.vapi.ai`, `dashboard.eu.vapi.ai` et `sip.eu.vapi.ai` existent, mais **« available only with the Premier Success Package »**, sur devis [S9]. Les fournisseurs STT, TTS et LLM par défaut peuvent router hors UE : il faut ses propres clés (BYOK) et des endpoints UE [S10].
- **DPA et transferts** :
  - La page RGPD mentionne des clauses contractuelles types (SCC) pour les transferts vers les États-Unis, mais aucun DPA téléchargeable [S10].
  - Une demande de fonctionnalité publique réclame la certification DPF, ce qui indique qu'elle n'est pas acquise [S11].
  - Un ancien fil signale qu'obtenir un DPA signé était difficile (⚠️ NV aujourd'hui) [S10].
- **Rétention** [S1][S19] :
  - 14 jours (gratuit), 30 jours (Core) ou 180 jours (Pro).
  - **ZDR** (Zero Data Retention) : enregistrements, transcriptions et logs ne sont pas conservés après l'appel, seules les métadonnées restent.
  - Enregistrement, transcription et logs s'activent artefact par artefact dans l'assistant.
  - ZDR et mode HIPAA sont mutuellement exclusifs.
- **Certifications** : SOC 2 Type II officiel [S31]. Le site met en avant « SOC 2, HIPAA, and PCI compliant » [S28]. ISO 27001 n'apparaît que sur un profil tiers (⚠️ NV) [S31].

#### 1.7 Facilité pour un débutant

- Il existe un dashboard no-code et un SDK serveur TypeScript officiel (`server-sdk-typescript`) [S32].
- En revanche :
  - Le produit est très « API-first ».
  - Certains réglages, comme `timeoutSeconds`, ne sont accessibles que par l'API [S8].
  - La facture combine 4 à 5 lignes distinctes.

---

### 2. Retell AI

#### 2.1 Prix [S2]

| Poste | Montant |
|---|---|
| Voice engine (infra Retell, STT inclus) | **0,055 $/min** |
| LLM (Standard) | GPT-5 nano à 0,0016 $ ; GPT-4.1 nano à 0,0032 $ ; **GPT-5 mini à 0,008 $** ; GPT-4.1 mini à 0,0128 $ ; Gemini 3.1 Flash Lite à 0,008 $ ; Gemini 3.0 Flash à 0,016 $ ; **Claude 4.5 Haiku à 0,025 $** ; GPT-4.1 à 0,045 $ /min. GPT-4o-mini ne figure pas dans la liste. La page cite aussi un « Claude 5.5 Haiku » à 0,0032 $/min (⚠️ NV, chiffre surprenant) |
| TTS | Voix Retell, Cartesia, Minimax, Fish, OpenAI ou Inworld à **0,015 $/min** ; ElevenLabs Flash à 0,040 $/min ; ElevenLabs Multilingual v2 à 0,06 $/min ; v3 et v4 à 0,08–0,10 $/min |
| Téléphonie | Numéros Retell (Twilio ou Telnyx) à 0,015 $/min ; **SIP ou téléphonie personnalisée : 0 $ côté Retell** |
| Numéro | 2 $/mois (numéro Retell US/CA) ; numéro personnalisé importé gratuit |
| Concurrence | **20 appels simultanés inclus**, puis 8 $ par appel et par mois |
| Offre gratuite | **10 $ de crédits** |
| Options | Débruitage avancé +0,005 $/min ; suppression des PII +0,01 $/min ; base de connaissances +0,005 $/min |
| Facturation | Arrondie à la seconde ; les silences comptent ; les appels échoués ne sont pas facturés ; **après un transfert, les frais d'agent s'arrêtent** mais la téléphonie continue |

#### 2.2 Français

- **STT** : Azure, Deepgram, Soniox et AssemblyAI, avec des modes « vitesse », « précision » ou personnalisé. Retell peut basculer automatiquement vers un autre fournisseur [S33].
- Un fil de la communauté signale des *rollbacks* de transcription avec Soniox en fr-FR, qui provoquent des redémarrages du LLM [S34]. À tester et, si besoin, à forcer sur Deepgram ou Azure.
- **TTS français** : Cartesia, ElevenLabs et Minimax sont listés [S2]. La qualité réelle en français reste à vérifier par des appels de test (⚠️ NV).

#### 2.3 Latence

- Retell annonce « ~600ms latency » sur sa page d'accueil [S35].
- Mesures tierces : de 700 à 900 ms [S29] (non vérifiées en français).

#### 2.4 Téléphonie

- Achat de numéros **US et Canada uniquement**. Pour un numéro français : téléphonie personnalisée (SIP) ou import d'un numéro existant [S13].
- **Transfert** [S15] :
  - **À froid** par SIP REFER ou SIP INVITE (le fournisseur doit accepter REFER et la présentation du numéro).
  - **À chaud** : l'agent vérifie qu'un humain a décroché et peut lui parler sans que l'appelant entende.
  - Une variante « agentic warm transfer » existe aussi.
  - Le temps d'agent pendant le briefing est facturé.
  - Des utilisateurs signalent des transferts à froid coupés au bout d'environ 5 s [S15].

#### 2.5 Outils (custom functions) [S36]

- **Requête** : POST par défaut, avec un corps `{name, call, args}` (`call` contient le contexte et la transcription). Une option « args only » envoie seulement les arguments.
- **Sécurité** : en-tête **`X-Retell-Signature`** (HMAC-SHA256 du corps, signé avec la clé API), vérifiable avec `Retell.verify` dans le SDK Node. Les requêtes viennent de l'IP fixe 100.20.5.228 ; des en-têtes personnalisés sont possibles.
- **Timeout** : de 1 s à 10 min, 2 min par défaut.
- **Nouvelles tentatives** : `max_retry` de 0 à 5 (attention à l'idempotence côté backend).
- **Réponse** : limitée à 15 000 caractères.
- **Attente** : « Talk While Waiting » (phrase générée ou fixe) ou bruit de frappe. Un mode asynchrone existe aussi.

#### 2.6 RGPD et sécurité [S20]

- Retell se déclare « HIPAA compliant, GDPR compliant, SOC 2 Type 1 & Type 2 ». Le site affiche aussi ISO 27001 [S35] ; la page conformité ne le mentionne pas (⚠️ NV).
- Infrastructure AWS. **« We do not currently operate services within the European Union »** : il n'y a pas d'hébergement UE [S20][S21].
- **DPA avec SCC** auto-signable et gratuit [S20].
- **Rétention par agent** : de 1 jour à 2 ans (transcriptions, enregistrements, logs), avec possibilité de **ne rien stocker**. Niveaux : « tout », « sans PII » ou « attributs de base » [S20].
- Retell indique avoir des accords ZDR avec ses sous-traitants LLM, STT et TTS [S20].
- Les données ne servent pas à entraîner les modèles **seulement pour les clients Enterprise sous MSA** [S20]. Pour les autres, c'est à vérifier dans la politique de confidentialité (⚠️ NV).
- Aucune liste publique des sous-traitants trouvée (⚠️ NV) [S21].

#### 2.7 Facilité pour un débutant

- Dashboard complet, avec agents à prompt unique ou multiple et « conversation flow » visuel [S15].
- SDK Node avec fonction `verify` documentée [S36]. Le nom exact du paquet npm (`retell-sdk`) n'a pas été vérifié (⚠️ NV).

---

### 3. ElevenLabs Agents (ex-Conversational AI, « ElevenAgents »)

#### 3.1 Prix [S3]

| Plan | Prix/mois | Minutes incluses | Appels simultanés |
|---|---|---|---|
| Free | 0 $ | 15 | 4 |
| Starter | 6 $ (1 $ le 1er mois) | 75 | 6 |
| **Creator** | **22 $** (11 $ le 1er mois) | **275** | **10** |
| Pro | 99 $ | 1 238 | 20 |
| Scale | 299 $ | 3 738 | 30 |
| Business | 990 $ | 12 375 | 40 |

- Minute supplémentaire : **0,08 $/min**, quel que soit le plan.
- « Burst » jusqu'à 3 fois la concurrence du plan, facturé 0,16 $/min.
- **Le LLM n'est pas inclus** : il est refacturé au tarif du fournisseur, **sans marge** [S3][S37]. Certains modèles Gemini et Claude passent par les tarifs régionaux Vertex, soit +10 % pour le trafic US et UE [S37].
- Pas de frais de téléphonie ElevenLabs : Twilio ou l'opérateur SIP facture directement [S3].
- Le prix unique à la minute inclut STT (ASR maison), TTS et prise de parole [S38].
- Les remises silence ou setup n'apparaissent pas sur la page (⚠️ NV).

#### 3.2 Français

- Le TTS couvre plus de 70 langues et l'agent 31 langues [S38]. La page ne détaille pas le français, mais ElevenLabs est la référence du marché en TTS multilingue.
- Aucun banc de test indépendant en français trouvé (⚠️ NV).
- LLM au choix : GPT-4o Mini, Gemini 2.5 / 3.x Flash, Claude Haiku 4.5, etc. [S37].

#### 3.3 Latence

- La documentation dit « low-latency » sans chiffre officiel de bout en bout [S38].
- Mesure tierce : de 700 à 900 ms [S29] (⚠️ NV). Les « < 100 ms » parfois cités concernent le TTS seul [S29].

#### 3.4 Téléphonie

- **Import natif Twilio** : il suffit du SID et d'un token, puis ElevenLabs configure le numéro automatiquement. Appels entrants et sortants [S16].
- **SIP trunk** : TLS 1.2 ou plus, SRTP, authentification digest. Des endpoints statiques régionaux (`eu`) existent, en Enterprise uniquement [S17].
- La file d'attente d'appels est documentée [S17].
- **Transfert** (`transfer_to_number`) [S39] :
  - **Conférence** (défaut, à chaud) avec un **message parlé à l'artisan** (`agent_message`), uniquement avec Twilio natif.
  - **Blind** (Twilio natif uniquement).
  - **SIP REFER** (SIP trunk).
  - Un `client_message` est lu à l'appelant pendant le transfert.

#### 3.5 Outils (server tools / webhooks)

- **Configuration** [S40] : URL avec paramètres de chemin, méthode, en-têtes, paramètres de corps et de requête. Les variables dynamiques peuvent être alimentées par la réponse.
- **Authentification** [S40] : en-tête de type **Secret** (Bearer), OAuth2 client-credentials, OAuth2 JWT ou Basic.
- **Webhook post-appel** : signé en HMAC-SHA256 dans l'en-tête `ElevenLabs-Signature` (`t=…,v0=…`), avec une aide `constructEvent` dans le SDK JS [S41].
- **Pendant l'outil** : `pre_tool_speech` (`auto`, `force` ou `off`) et un « tool call sound » d'ambiance [S42][S40].
- **Timeout** : `response_timeout_secs` vaut 30 s par défaut (de 5 à 120 s), documenté pour les outils MCP [S42]. Le même réglage pour les server tools n'est pas confirmé (⚠️ NV).

#### 3.6 RGPD et sécurité

- Les données sont **hébergées aux États-Unis par défaut**. Des environnements isolés existent dans l'UE, en Inde et à Singapour, **en Enterprise uniquement** [S22].
- Même en résidence UE, le traitement peut avoir lieu hors UE, sauf en combinant ZRM et API [S22].
- Le **Zero Retention Mode** est Enterprise uniquement [S43].
- **Rétention configurable par agent** [S44] :
  - 2 ans par défaut.
  - N jours au choix (30, 90…).
  - 0 = suppression programmée.
  - Le réglage peut s'appliquer rétroactivement.
- **DPA public** [S23] ; **certification EU-US DPF**, avec ses extensions UK et Suisse [S24]. Liste des sous-traitants sur compliance.elevenlabs.io [S23] (contenu non consulté, ⚠️ NV).
- **Certifications** : SOC 2 [S22]. BAA HIPAA en Enterprise [S3]. ISO 27001 non trouvé (⚠️ NV).

#### 3.7 Facilité pour un débutant

- Dashboard no-code et **constructeur visuel de workflows** [S38].
- SDK officiel **`@elevenlabs/elevenlabs-js`**, avec types TypeScript [S45].
- C'est la mise en route la plus simple des quatre : une facture unique, un seul fournisseur voix.

---

### 4. LiveKit Agents (framework open source) + LiveKit Cloud

#### 4.1 Prix [S4][S5]

| Poste | Build (0 $) | Ship (à partir de 50 $/mois) | Scale (à partir de 500 $/mois) |
|---|---|---|---|
| Minutes de session agent | 1 000 incluses | 5 000 incluses, puis 0,01 $/min | 50 000 incluses, puis 0,01 $/min |
| Sessions agent simultanées | 5 | 20 | jusqu'à 600 |
| Crédits d'inférence | 2,50 $ | 5 $ | 50 $ |
| Minutes SIP tiers (Twilio, Telnyx…) | 1 000 | 5 000, puis 0,004 $/min | 50 000, puis 0,003 $/min |
| Numéros LiveKit | 1 numéro US gratuit | 1 gratuit, puis 1 $/mois | idem |
| Région pinning réseau, SOC 2, BAA | non | non | oui |

- **Inférence LiveKit** (tarifs Build et Ship) [S5] :
  - **STT** : Deepgram Nova-3 multilingue à 0,0058 $/min (monolingue à 0,0048 $/min [S4]) ; Deepgram Flux multilingue à 0,0078 $/min ; Cartesia Ink 2 à 0,009 $/min ; AssemblyAI à partir de 0,0025 $/min.
  - **LLM** : GPT-4o mini à 0,15 $ en entrée et 0,60 $ en sortie par million de tokens ; GPT-4.1 mini à 0,40 $ / 1,60 $ ; Gemini 3.1 Flash Lite à 0,25 $ / 1,50 $.
  - **TTS** : Cartesia Sonic 3 à **50 $/M caractères** ; Inworld TTS 2.0 à 25 $/M ; Inworld Flash à 15 $/M ; Deepgram Aura-2 à 30 $/M.
  - ElevenLabs n'apparaît plus dans l'inférence LiveKit. Un site tiers indique un retrait en septembre 2026 [S46]. Il reste utilisable avec sa propre clé via un plugin (⚠️ NV).
- **Exemple du calculateur officiel** : 0,0479 $/min pour un appel téléphonique, détaillé ainsi : session 0,01 $, téléphonie 0,01 $, LLM 0,0014 $, STT 0,0075 $, TTS 0,009 $ et observabilité 0,01 $ [S4].
- **Limites du plan Build** [S30] :
  - Les agents déployés peuvent s'éteindre et mettre **10 à 20 s** à redémarrer, ce qui est rédhibitoire pour un standard téléphonique.
  - Les quotas sont des plafonds durs : au-delà, les requêtes échouent.
  - Conséquence : **en production, prévoir Ship (≥ 50 $/mois)**.

#### 4.2 Français

- On choisit librement ses composants : Deepgram Nova-3 en français [S26], Cartesia, Inworld, etc. [S5].
- Le détecteur de tour de parole et l'« Adaptive Interruption » sont gratuits sur LiveKit Cloud [S4]. Leur prise en charge du français n'est pas confirmée (⚠️ NV).

#### 4.3 Latence

- Pas de chiffre officiel trouvé. La latence dépend des modèles et de la région (⚠️ NV).

#### 4.4 Téléphonie [S18][S25]

- LiveKit Phone Numbers : **US uniquement**.
- SIP trunk BYO testé avec Twilio, Telnyx, Plivo, Sinch, DIDWW, Wavix, etc.
- **Transfert à froid** par SIP REFER ; **transfert à chaud** « agent-assisted ».
- DTMF pris en charge.
- **Endpoint SIP UE** `<sous-domaine>.eu.sip.livekit.cloud`. Les appels sortants peuvent partir de Marseille (`fr`) ou de Francfort (`de`).

#### 4.5 Outils

- Dans le code (Node.js) : `llm.tool()` dans la configuration de l'agent ; on appelle soi-même son backend en `fetch`. Contrôle total sur l'authentification, les timeouts et les messages d'attente [S47].
- L'**Agent Builder** no-code propose des outils HTTP, des secrets pour les en-têtes et l'envoi d'un résumé en fin d'appel. En revanche, la téléphonie ne figure pas parmi ses fonctionnalités et l'export de code se fait **uniquement en Python** [S48].

#### 4.6 RGPD et sécurité

- **Région de données UE (Francfort)** choisie à la création du projet, sans retour possible. Elle couvre analytique, transcriptions, enregistrements et traces [S25].
- **Agents hébergés en `eu-central`**. **Épinglage de l'inférence UE activé par défaut** pour les nouveaux projets UE, avec moins de modèles disponibles [S25].
- L'épinglage réseau des médias n'existe qu'en Scale ou plus [S25].
- **DPA** accepté via les CGU, avec SCC. La liste des sous-traitants est publique [S25][S49].
- L'inférence LiveKit fonctionne en **rétention zéro**. Les enregistrements vont directement dans votre propre bucket [S49].
- **Certifications** : SOC 2 Type II ; **ISO 27001 « en cours »** ; BAA HIPAA en Scale ou Enterprise [S49].
- C'est **le seul des quatre à offrir un vrai traitement dans l'UE en libre-service**. Les plugins tiers (Twilio, LLM, etc.) restent à configurer en UE un par un [S25].

#### 4.7 Facilité pour un débutant

- **Faible.** Il faut écrire, déployer et maintenir un worker agent en Python ou Node.js. Le SDK Node 1.x existe [S47] mais les outils prêts à l'emploi sont en bêta côté Node [S47].
- C'est le meilleur choix en coût marginal et en maîtrise des données, mais pas pour un MVP mené par un débutant.

---

### 5. Téléphonie française (commun à tous)

- **Twilio France** [S50] :
  - Numéro local à **1,35 $/mois**.
  - **Appel entrant vers un numéro local : 0,0100 $/min**.
  - Interface SIP ou BYOC : **0,0040 $/min**.
  - Appel sortant vers la France : 0,0187 $/min (vers un mobile depuis l'EEE : 0,0404 $/min).
- **Contraintes réglementaires** : adresse en France obligatoire (boîte postale refusée), **extrait K-bis** et pièce d'identité du représentant légal. Le traitement prend plusieurs jours ouvrés [S51]. Il faut l'anticiper avant le pilote.
- Hypothèse retenue dans les calculs :
  - **0,010 $/min** pour un numéro Twilio importé nativement (Vapi, ElevenLabs).
  - **0,014 $/min** par SIP (Retell, LiveKit), soit l'entrant à 0,010 $ plus l'interface SIP à 0,004 $.
  - Le coût exact d'Elastic SIP Trunking en origination France n'a pas été vérifié (⚠️ NV).

---

### 6. Function calling : comparatif détaillé

| | Vapi | Retell | ElevenLabs | LiveKit |
|---|---|---|---|---|
| Format | POST `tool-calls` ; réponse `results[{toolCallId,result}]` toujours en HTTP 200 [S6] | POST `{name, call, args}` ou args seuls ; réponse 2xx libre, max 15 000 caractères [S36] | Webhook configurable (méthode, chemin, requête, corps) [S40] | Code libre (`llm.tool`) [S47] |
| Timeout | 20 s par défaut, de 1 à 300 s [S8] | 120 s par défaut, de 1 s à 10 min, jusqu'à 5 nouvelles tentatives [S36] | 30 s par défaut, de 5 à 120 s (MCP ; ⚠️ NV pour les webhooks) [S42] | Libre |
| Authentification | Bearer, OAuth2, **HMAC** [S7] | **HMAC `X-Retell-Signature`** + IP fixe [S36] | Secret Bearer, OAuth2, JWT, Basic ; HMAC en post-appel [S40][S41] | Libre |
| Message d'attente | Request Start / Delayed / Failed [S6] | Talk While Waiting / bruit de frappe [S36] | `pre_tool_speech` + son d'ambiance [S42] | Libre (`session.say`) |
| Transfert à chaud vers l'artisan | Twilio uniquement, fiabilité discutée [S14] | Oui (SIP) [S15] | Oui (conférence Twilio + message à l'artisan) [S39] | Oui (« agent-assisted ») [S18] |

---

### 7. Estimation des coûts

#### 7.1 Hypothèses

- Appel de **3 minutes**, entrant, numéro Twilio France.
- **LLM** de type « mini » (GPT-4o-mini, GPT-5 mini ou équivalent) : environ 4 tours de parole par minute, environ 3 000 tokens d'entrée par tour (prompt système, définitions d'outils, historique) et environ 60 tokens de sortie. Au tarif GPT-4o-mini de 0,15 $ / 0,60 $ par million [S5], cela donne **≈ 0,002 $/min**. On arrondit à **0,003–0,005 $/min** par prudence. Le calculateur Vapi affiche au minimum 0,0077 $/min pour OpenAI [S1], c'est cette valeur qui est retenue pour Vapi.
- **TTS** : l'agent parle environ 40 % du temps, soit environ 300 caractères synthétisés par minute d'appel (⚠️ hypothèse).
- **STT** : Deepgram Nova-3 en français, ou le STT inclus dans l'offre.
- **Téléphonie** : voir §5 (0,010 ou 0,014 $/min, plus 1,35 $/mois de numéro).
- **Taux de change : 1 € = 1,15 $ (1 $ ≈ 0,87 €)**. C'est une approximation : le dernier cours trouvé est de 1,12 $ le 2026-10-11 et des articles évoquent environ 1,15 $ début novembre [S52]. Il n'y a pas de cours en direct vérifié au 2026-11-06 (⚠️ NV).
- 100 appels de 3 min, soit **300 min par mois**.

#### 7.2 Coût par minute (hors téléphonie)

| Fournisseur | Décomposition | Total $/min |
|---|---|---|
| Vapi | 0,05 (plateforme) + 0,0099 (Deepgram) + 0,0077 (LLM OpenAI bas de fourchette) + 0,0146 à 0,0238 (ElevenLabs) [S1] | **≈ 0,082 à 0,091** |
| Retell (voix Cartesia ou plateforme) | 0,055 + 0,008 (GPT-5 mini) + 0,015 [S2] | **0,078** |
| Retell (voix ElevenLabs Flash) | 0,055 + 0,008 + 0,040 [S2] | 0,103 |
| ElevenLabs | 0,08 (tout compris) + ≈ 0,003 (LLM mini) [S3] | **≈ 0,083** |
| LiveKit (Ship, inférence LiveKit) | 0 (session incluse dans les 5 000 min) + 0,0048 (Nova-3 mono) + ≈ 0,002 (GPT-4o mini) + ≈ 0,015 (Cartesia Sonic 3 : 300 caractères × 50 $/M) [S4][S5] | **≈ 0,022** (+ 0,01 si observabilité [S4]) |

#### 7.3 Appel de 3 minutes

| Fournisseur | Hors téléphonie | Téléphonie (3 min) | **Avec téléphonie** | En € (avec téléphonie) |
|---|---|---|---|---|
| Vapi | 0,25 à 0,27 $ | 0,030 $ | **≈ 0,28 à 0,30 $** | ≈ 0,25 € |
| Retell (Cartesia) | 0,234 $ | 0,042 $ (SIP) | **≈ 0,28 $** | ≈ 0,24 € |
| ElevenLabs | ≈ 0,25 $ | 0,030 $ | **≈ 0,28 $** | ≈ 0,24 € |
| LiveKit (Ship) | ≈ 0,066 $ | 0,042 $ (SIP) | **≈ 0,11 $** (+ part du forfait) | ≈ 0,09 € |

#### 7.4 Mois à 100 appels de 3 minutes (300 min)

| Fournisseur | Variable hors téléphonie | Fixes | Téléphonie (300 min + numéro) | **Total/mois** | **≈ €** |
|---|---|---|---|---|---|
| Vapi (sans pack) | 24,6 à 27,3 $ | 0 $ | 3,0 + 1,35 $ | **≈ 29 à 32 $** | ≈ 25–28 € |
| Vapi + Core (ZDR, 30 jours de rétention, 10 appels simultanés) | 24,6 à 27,3 $ | 29 $ | 4,35 $ | **≈ 58 à 61 $** | ≈ 50–53 € |
| Retell (Cartesia) | 23,4 $ | 0 $ | 4,2 + 1,35 $ | **≈ 29 $** (10 $ de crédits offerts le 1er mois) | ≈ 25 € |
| Retell (ElevenLabs Flash) | 30,9 $ | 0 $ | 5,55 $ | ≈ 36 $ | ≈ 32 € |
| ElevenLabs Creator | 25 min de dépassement × 0,08 = 2 $ + LLM ≈ 0,9 $ | 22 $ | 3,0 + 1,35 $ | **≈ 29 $** | ≈ 25 € |
| LiveKit Ship | 6,6 $ − 5 $ de crédits ≈ 1,6 $ | 50 $ | 4,2 + 1,35 $ | **≈ 57 $** | ≈ 50 € |
| LiveKit Build (développement uniquement) | ≈ 6,6 $, plafonné à 2,50 $ de crédits puis BYOK | 0 $ | 5,55 $ | ≈ 10–12 $ | ≈ 9–10 € |

- **Lecture** : à 300 min par mois, Vapi, Retell et ElevenLabs coûtent pratiquement pareil, autour de 25 €. LiveKit ne devient moins cher qu'au-delà d'environ 1 500 à 2 000 min par mois, à cause du forfait Ship.
- Tous les scénarios restent **dans le budget de 50 à 150 €/mois**, même en ajoutant les tests de développement (prévoir 50 à 100 min de tests par mois).

---

### 8. Matrice RGPD

| | Vapi | Retell | ElevenLabs | LiveKit |
|---|---|---|---|---|
| DPA | À demander, pas de document public [S10] | Auto-signable, gratuit [S20] | Public [S23] | Click-through [S25] |
| Mécanisme de transfert | SCC [S10] ; DPF absent [S11] | SCC [S20] | **DPF** + SCC [S24][S23] | SCC [S25] |
| Traitement dans l'UE | Premier uniquement (sur devis) [S9] | Non [S20] | Enterprise uniquement [S22] | **Oui en libre-service** [S25] |
| Rétention configurable | 14 / 30 / 180 jours selon le pack ; ZDR à partir de Core [S1][S19] | **De 1 jour à 2 ans, ou rien stocké, par agent** [S20] | **N jours ou 0, par agent** (2 ans par défaut) [S44] | Données d'observabilité désactivables ; enregistrements dans votre bucket [S25][S49] |
| Désactiver l'enregistrement | Oui (artefact par artefact) [S19] | Oui (« opt-out ») [S20] | Rétention 0 [S44] ; ZRM en Enterprise [S43] | Oui (par défaut, rien sans configuration) [S49] |
| Certifications | SOC 2 Type II [S31] | SOC 2 Type 1 et 2, HIPAA ; ISO 27001 affiché sur le site [S20][S35] | SOC 2 [S22] | SOC 2 Type II ; ISO 27001 en cours [S49] |
| Sous-traitants publics | Liste partielle (outils SaaS) [S10] | Non trouvée (⚠️ NV) | compliance.elevenlabs.io [S23] | Oui [S49] |

**Points d'attention valables pour tous** (rappels généraux, non tirés des sources ci-dessus, à valider avec un juriste) :

- Informer l'appelant qu'il parle à une IA et que l'appel peut être enregistré ou transcrit. L'obligation de transparence de l'AI Act (art. 50) s'appliquerait à partir d'août 2026 (⚠️ NV ici).
- Tenir un registre des traitements et réaliser une AIPD légère.
- Choisir une rétention courte (par exemple 30 jours), car le backend stocke déjà la demande qualifiée.
- Choisir un LLM dont la région UE est configurable si possible.
- Avec Vapi, Retell et ElevenLabs en offre standard, les données transitent et sont stockées **aux États-Unis**. Cela reste légal avec un DPA et des SCC ou le DPF, mais il faut le mentionner dans la politique de confidentialité.

---

### 9. Recommandation

#### Choix principal pour le MVP et le pilote : **ElevenLabs Agents (plan Creator à 22 $/mois)**

1. **Le plus simple pour un débutant.** Un dashboard no-code, des workflows visuels, un fournisseur unique pour STT, TTS et orchestration, et un SDK TypeScript officiel [S38][S45]. L'import Twilio se fait avec un SID et un token, sans configurer de SIP [S16]. Chez Retell, un numéro français passe obligatoirement par du SIP ou un import [S13].
2. **Le français.** ElevenLabs est la référence en TTS multilingue. STT et TTS sont faits maison, donc pas d'empilement de fournisseurs à régler (la qualité exacte reste à valider par des appels test, ⚠️ NV).
3. **Les besoins métier sont couverts.** Webhooks avec secret ou OAuth vers le backend TS ; `pre_tool_speech` (« je regarde le planning… ») ; **transfert à chaud en conférence avec message à l'artisan** via Twilio natif [S39][S40][S42].
4. **Le RGPD est le plus facile à documenter parmi les offres US.** DPA public, **certification DPF**, rétention réglable par agent jusqu'à 0, SOC 2 [S23][S24][S44][S22]. Moins de sous-traitants en chaîne (STT et TTS internes).
5. **Le coût est prévisible.** Environ 29 $ (≈ 25 €) par mois pour 300 min, avec 10 appels simultanés, ce qui suffit largement pour 3 villes pilotes [S3].
6. **Limites à accepter.**
   - Stockage aux États-Unis par défaut ; résidence UE et ZRM en Enterprise uniquement [S22][S43].
   - Le LLM est refacturé à part [S3].
   - Le timeout des server tools n'est pas confirmé : le backend doit répondre en moins de 5 s.
   - Il faut un numéro Twilio France, avec K-bis et adresse en France [S51].

#### Plan B : **Retell AI**

- Il bascule si la qualité du français, la latence ou les transferts d'ElevenLabs déçoivent pendant les tests.
- Atouts :
  - Coût équivalent (≈ 29 $/mois), sans abonnement, 10 $ offerts, **20 appels simultanés inclus** [S2].
  - **Outils les plus robustes** : HMAC `X-Retell-Signature` avec vérification par SDK, timeouts et nouvelles tentatives configurables [S36].
  - Transferts à froid et à chaud [S15].
  - Rétention de 1 jour à 2 ans ou aucun stockage [S20].
  - DPA avec SCC auto-signable [S20].
  - La facturation d'agent s'arrête après le transfert [S2].
- Inconvénients :
  - Aucun service dans l'UE [S20].
  - Numéro français à raccorder en SIP [S13].
  - Instabilités STT signalées en fr-FR avec Soniox [S34].

#### Trajectoire V2 (pas pour le MVP) : **LiveKit Agents + LiveKit Cloud en région UE**

- À envisager si un client, un assureur ou une fédération d'artisans **exige un traitement dans l'UE**, ou quand le volume dépasse environ 2 000 min par mois.
- Avantages : seul fournisseur avec projet UE, agents à Francfort, inférence épinglée UE et SIP UE en libre-service [S25] ; coût marginal environ 4 fois plus bas [S4][S5].
- Contreparties : code Node ou Python à maintenir, plan Ship à 50 $/mois minimum pour éviter les démarrages à froid [S30], Agent Builder sans téléphonie et export en Python uniquement [S48].

#### Écarté : **Vapi**

- Coût comparable, mais facture fragmentée et région UE réservée au pack Premier sur devis [S9].
- Pas de certification DPF [S11].
- Transfert à chaud limité à Twilio et signalé peu fiable [S14].
- Plus technique que nécessaire pour un débutant.

#### Plan d'action suggéré

1. Constituer le dossier réglementaire Twilio France (K-bis, adresse) dès maintenant [S51].
2. Créer un agent ElevenLabs (plan Free puis Creator) avec 5 outils webhook vers le backend TS. Protéger les appels par un secret Bearer et vérifier la signature HMAC du webhook post-appel [S40][S41].
3. Régler la rétention à 30 jours ou moins [S44] et signer ou archiver le DPA [S23].
4. Faire une campagne de 30 appels test en français (accents savoyards, bruit de chantier, numéros de téléphone et adresses dictés) avec mesure de la latence. Reproduire le même scénario sur Retell avec les 10 $ de crédits pour trancher sur des données réelles.

---

### 10. Non vérifié ou incertain (récapitulatif)

- Latences réelles en français pour les quatre fournisseurs : aucun banc de test indépendant trouvé [S29].
- Timeout des server tools ElevenLabs (seul le timeout MCP est documenté) [S42].
- Présence de la ZDR dans le pack gratuit Vapi ; obtention effective d'un DPA Vapi [S1][S10].
- Certification ISO 27001 chez Retell (affichée sur le site, absente de la page conformité) [S35][S20].
- Usage des données Retell pour l'entraînement hors clients Enterprise ; liste des sous-traitants Retell [S20][S21].
- Coût exact d'Elastic SIP Trunking pour l'origination France, et éventuels frais Twilio Media Streams [S50].
- Retrait d'ElevenLabs de l'inférence LiveKit (source tierce) [S46].
- Prise en charge du français par le détecteur de tours de parole LiveKit.
- Taux de change du jour [S52].
- Ligne « Claude 5.5 Haiku à 0,0032 $/min » chez Retell, incohérente avec Claude 4.5 Haiku à 0,025 $/min [S2].
- Hypothèses de consommation de tokens et de caractères TTS par minute (§7.1) : ce sont des estimations, à recalculer avec les journaux réels.

---

### Sources (toutes consultées le 2026-11-06)

- [S1] Vapi, Pricing : https://vapi.ai/pricing
- [S2] Retell AI, Pricing : https://www.retellai.com/pricing
- [S3] ElevenLabs, ElevenAgents pricing : https://elevenlabs.io/pricing/agents
- [S4] LiveKit, Pricing : https://livekit.com/pricing
- [S5] LiveKit, Inference pricing : https://livekit.com/pricing/inference
- [S6] Vapi Docs, Custom tools : https://docs.vapi.ai/tools/custom-tools
- [S7] Vapi Docs, Server authentication : https://docs.vapi.ai/server-url/server-authentication
- [S8] Vapi Docs, API request tool reliability (timeoutSeconds) : https://docs.vapi.ai/tools/api-request/reliability.md ; forum : https://support.vapi.ai/t/26751915/increasing-the-timeout-seconds-for-tools
- [S9] Vapi Docs, EU region and data residency : https://docs.vapi.ai/security-and-privacy/eu-region
- [S10] Vapi Docs, GDPR : https://docs.vapi.ai/security-and-privacy/GDPR ; fil support : https://support.vapi.ai/t/28506665/request-for-gdpr-compliant-eu-deployment-info
- [S11] Vapi Canny, demande de certification EU-US DPF : https://vapi.canny.io/feature-requests/p/certification-under-the-eu-us-dpf-certification-for-vapi-superpowered-labs-inc
- [S12] Vapi Docs, Free telephony : https://docs.vapi.ai/free-telephony ; Import Twilio : https://docs.vapi.ai/phone-numbers/import-twilio ; support +33 : https://support.vapi.ai/t/18870198/ordering-a-33-phone-number-france
- [S13] Retell Docs, Purchase number : https://docs.retellai.com/deploy/purchase-number
- [S14] Vapi Docs, Call forwarding : https://docs.vapi.ai/call-forwarding ; Transfer call tool : https://docs.vapi.ai/tools/transfer-call ; forum : https://support.vapi.ai/t/27541733/warm-transfers-not-working-at-all-all-transfers-are-blind
- [S15] Retell Docs, Transfer call : https://docs.retellai.com/build/single-multi-prompt/transfer-call ; forum : https://community.retellai.com/t/call-transfer-rings-only-5-seconds-before-returning-to-ai/712
- [S16] ElevenLabs Docs, Twilio native integration : https://elevenlabs.io/docs/agents-platform/phone-numbers/twilio-integration/native-integration
- [S17] ElevenLabs Docs, SIP trunking : https://elevenlabs.io/docs/agents-platform/phone-numbers/sip-trunking
- [S18] LiveKit Docs, Telephony : https://docs.livekit.io/telephony/
- [S19] Vapi Docs, Zero Data Retention : https://docs.vapi.ai/security-and-privacy/zero-data-retention
- [S20] Retell Docs, Compliance : https://docs.retellai.com/general/compliance
- [S21] Retell Community, EU GDPR compliance : https://community.retellai.com/t/eu-client-gdpr-compliance-data-residency-subprocessors-dpa-full-breakdown-questions-for-the-team/2332
- [S22] ElevenLabs Docs, Data residency : https://elevenlabs.io/docs/overview/administration/data-residency ; GDPR : https://elevenlabs.io/docs/conversational-ai/legal/gdpr
- [S23] ElevenLabs, DPA : https://elevenlabs.io/dpa
- [S24] ElevenLabs, EU-US Data Privacy Framework policy : https://elevenlabs.io/eu-us-data-privacy-framework-policy
- [S25] LiveKit Docs, EU data residency : https://docs.livekit.io/deploy/admin/regions/data-residency
- [S26] Deepgram, Nova-3 French support : https://deepgram.com/learn/deepgram-expands-nova-3-with-spanish-french-and-portuguese-support
- [S27] Vapi Support, Nova-3 et mauvaise langue : https://support.vapi.ai/t/27522217/nova-3-it-sometimes-transcribes-audio-in-the-incorrect-langu
- [S28] Vapi, page d'accueil : https://vapi.ai/
- [S29] Comparatifs tiers de latence (non officiels) : https://www.morphllm.com/best-ai-voice-agent-platforms ; https://www.softwareseni.com/voice-agent-latency-solved-enough-for-production-benchmarks-and-architecture-tradeoffs
- [S30] LiveKit Docs, Quotas & limits : https://docs.livekit.io/deploy/admin/quotas-and-limits/
- [S31] Vapi Docs, SOC : https://docs.vapi.ai/security-and-privacy/soc ; profil tiers : https://trustlists.org/company/vapi/
- [S32] Vapi Docs, Server SDKs : https://docs.vapi.ai/server-sdks ; https://github.com/VapiAI
- [S33] Retell Docs, ASR providers : https://docs.retellai.com/build/asr-providers
- [S34] Retell Community, Soniox fr-FR rollback : https://community.retellai.com/t/stt-transcript-rollback-causes-repeated-llm-restarts-on-first-caller-utterance-soniox-fr-fr/3501
- [S35] Retell AI, page d'accueil : https://www.retellai.com/
- [S36] Retell Docs, Custom function : https://docs.retellai.com/build/single-multi-prompt/custom-function
- [S37] ElevenLabs Docs, LLM : https://elevenlabs.io/docs/agents-platform/customization/llm
- [S38] ElevenLabs Docs, Agents Platform overview : https://elevenlabs.io/docs/agents-platform/overview
- [S39] ElevenLabs Docs, Transfer to human : https://elevenlabs.io/docs/agents-platform/customization/tools/system-tools/transfer-to-human
- [S40] ElevenLabs Docs, Server tools : https://elevenlabs.io/docs/agents-platform/customization/tools/server-tools
- [S41] ElevenLabs Docs, Post-call webhooks : https://elevenlabs.io/docs/agents-platform/workflows/post-call-webhooks
- [S42] ElevenLabs Changelog 2026-04-27 (response_timeout_secs, pre_tool_speech) : https://elevenlabs.io/docs/changelog/2026/4/27.md
- [S43] ElevenLabs Docs, Zero Retention Mode : https://elevenlabs.io/docs/eleven-api/resources/zero-retention-mode ; HIPAA : https://elevenlabs.io/docs/agents-platform/legal/hipaa
- [S44] ElevenLabs Docs, Retention : https://elevenlabs.io/docs/agents-platform/customization/privacy/retention
- [S45] ElevenLabs, SDK JS/TS : https://github.com/elevenlabs/elevenlabs-js
- [S46] Usagepricing.com (tiers), retrait d'ElevenLabs de l'inférence LiveKit : https://www.usagepricing.com/blueprint/activity/livekit-2026-09-07-elevenlabs-dropped-rime-free
- [S47] LiveKit Docs, migration Node.js v1 : https://docs.livekit.io/reference/migration-guides/v0-migration/nodejs/ ; outils prêts à l'emploi : https://docs.livekit.io/agents/prebuilt/tools.md
- [S48] LiveKit Docs, Agent Builder : https://docs.livekit.io/agents/start/builder/
- [S49] LiveKit, Security : https://livekit.com/security
- [S50] Twilio, Voice pricing France : https://www.twilio.com/en-us/voice/pricing/fr
- [S51] Twilio, France regulatory guidelines : https://www.twilio.com/en-us/guidelines/fr/regulatory
- [S52] Taux EUR/USD (indicatif) : https://30rates.com/eur-usd-forecast-tomorrow-this-week ; https://www.poundsterlinglive.com/history/EUR-USD-2026

---

## Annexe B — Téléphonie et SMS (Twilio, SIP français et européens)


**Date de la recherche et de consultation de toutes les sources : 2026-11-06.**
Tous les prix sont **hors taxes**, sauf mention contraire. Ils sont relevés sur les pages publiques. Les grilles changent souvent : il faut les revérifier dans la console du fournisseur avant de s'engager.

**Taux de change utilisé :** 1 EUR = **1,1165 USD**, soit 1 USD = **0,8957 EUR**. C'est le taux de référence BCE du 2026-11-06. Source : API BCE, https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A (consulté le 2026-11-06).

Légende :
- ✅ vérifié sur une source officielle du fournisseur ou du régulateur ;
- 🟡 source tierce, forum ou source officielle ancienne ;
- ❌ non vérifié ou introuvable.

---

### 0. Synthèse en une page

| Besoin | Meilleure option démo (sans société) | Meilleure option pilote | Remarque clé |
|---|---|---|---|
| Numéro FR qui reçoit les appels | Appel web (WebRTC) dans Vapi ou Retell, ou numéro US gratuit Vapi | Twilio, numéro local (+33 4…) à 1,35 $/mois | Pour un particulier : pièce d'identité plus justificatif d'adresse **en France** |
| Renvoi depuis le mobile de l'artisan | Codes GSM `**61*`, `**62*`, `**67*`, `**004*` | Idem | L'artisan garde son numéro. Le 2e tronçon est facturé sur son forfait |
| Transfert vers le mobile de l'artisan | n/a | Twilio, appel sortant vers mobile FR à 0,0404 $/min (origine EEE) | **Risque de boucle** avec le renvoi conditionnel (voir §5) |
| SMS de confirmation | Twilio, sender ID alphanumérique à 0,0798 $/SMS (interdit en compte d'essai) ou OVH SMS à 0,06 €/SMS | Idem | **Ne jamais envoyer d'A2P depuis un 06/07.** Utiliser un sender alphanumérique |
| Coût téléphonie : 100 appels de 3 min, 100 SMS, 1 numéro | — | **≈ 10 à 12,5 €/mois** (Twilio) | Très inférieur au budget de 50 à 150 €. Le poste dominant sera l'IA vocale, pas la téléphonie |

---

### 1. Twilio

#### 1.1 Prix France (USD)

| Élément | Prix | Statut / source |
|---|---|---|
| Numéro local (géographique, +33 1 à 5) | **1,35 $/mois** | ✅ https://www.twilio.com/en-us/voice/pricing/fr (grille « current as of August 2026 ») |
| Numéro « international » avec SMS | « à partir de 1,15 $/mois » | ✅ https://www.twilio.com/en-us/sms/pricing/fr (grille d'octobre 2026) |
| Numéro mobile 06/07 : prix mensuel | Non affiché | ❌ Ni la page voix ni la page SMS ne l'affichent |
| Appel entrant sur numéro local | **0,0100 $/min** | ✅ page voix FR |
| Entrant via SIP interface / BYOC / navigateur | 0,0040 $/min | ✅ page voix FR |
| Sortant vers fixe FR | 0,0187 $/min | ✅ page voix FR |
| Sortant vers mobile FR, origine EEE | **0,0404 $/min** | ✅ page voix FR |
| Sortant vers mobile FR, origine hors EEE | **0,1603 $/min** (4 fois plus cher) | ✅ page voix FR |
| « Refer » (transfert SIP REFER) | 0,10 $ par refer | ✅ page voix FR |
| Elastic SIP Trunking, numéro local | 1,35 $/mois | ✅ https://www.twilio.com/en-us/sip-trunking/pricing/fr |
| Elastic SIP Trunking, origination (entrant) | **0,0060 $/min** | ✅ idem |
| Elastic SIP Trunking, terminaison vers mobile FR (EEE) | 0,0364 $/min (hors EEE : 0,1563 $/min) | ✅ idem |
| SMS sortant vers la France (long code ou alphanumérique) | **0,0798 $ par segment** (0,0782 $ entre 15 001 et 50 000 SMS) | ✅ page SMS FR |
| SMS entrant | 0,0075 $ | ✅ page SMS FR |
| Sender ID alphanumérique | Gratuit (on ne paie que les SMS) | ✅ page SMS FR |
| Frais d'échec d'envoi | 0,001 $ par message en statut « Failed » | ✅ page SMS FR |

Points de vigilance :
- La page SMS mentionne de possibles « carrier fees » supplémentaires, dont le montant pour la France n'est pas affiché ❌.
- Un SMS contenant des caractères hors GSM 03.38 (par exemple « ê », « â », « î », « ô », ou un emoji) passe en Unicode. Il est alors limité à 70 caractères par segment au lieu de 160, et **coûte 2 segments ou plus**. Les limites 160/70 sont tirées des guidelines Twilio FR ✅. La liste des caractères concernés vient d'une connaissance générale, non sourcée ici 🟡.

#### 1.2 Usages autorisés par type de numéro (Twilio, France) ✅
Source : https://www.twilio.com/en-us/guidelines/fr/regulatory

| Type | Préfixe | Capacités | Interdit |
|---|---|---|---|
| Local « polyvalent » | +33 1 à +33 5 | Voix uniquement, **pas de SMS** | Appels sortants automatisés, télémarketing, urgences |
| Mobile | +33 6, +33 73 à 78 | Voix et SMS | **Messagerie A2P**, appels automatisés, trafic sortant unidirectionnel, M2M |
| National polyvalent | +33 9 | Voix | Appels automatisés, télémarketing |
| National « plateforme technique » | +33 9 3903, 9 3924, 9 3920 | SMS et voix, **A2P conversationnel autorisé** | Appels unidirectionnels, télémarketing |
| National « polyvalent vérifié » (NPV) | +33 1 6229, 9 48353… | Appels sortants automatisés autorisés | — |
| Numéro gratuit 0800 à 0805 | — | Voix | **Réservé aux entreprises** |

Conséquence pour le produit : le numéro qui reçoit les appels sera un **04 (voix seule)**. Les SMS de confirmation partiront d'un **sender ID alphanumérique** (par exemple `MonArtisan`), qui ne permet pas la réponse. Si l'on veut des SMS bidirectionnels en A2P, il faut un 09 « plateforme technique » : disponibilité chez Twilio et justificatifs ❌ non vérifiés.

#### 1.3 Regulatory Bundle France

| Critère | Particulier (« Individual ») | Entreprise (« Business ») | Source |
|---|---|---|---|
| Identité | Pièce d'identité, passeport ou titre de séjour | **Extrait K-bis** mentionnant le représentant légal, numéro RCS ou SIREN/SIRET, site web, nom et e-mail du représentant | ✅ guidelines FR |
| Adresse | **En France**, boîte postale refusée | En France, boîte postale refusée | ✅ guidelines FR |
| Justificatif d'adresse | Pièce d'identité avec adresse, facture (énergie, télécom, eau), avis d'imposition, quittance de loyer ou titre de propriété | K-bis ou mêmes justificatifs | ✅ guidelines FR |
| Adresse dans la **zone** du préfixe (ex. 04 = Sud-Est) ? | La page actuelle des guidelines **n'en parle pas**. Le blog Twilio FR de **2020** l'exigeait (« un 01 exige une adresse en Île-de-France ») | Idem | ✅ guidelines (pas d'exigence de zone) / 🟡 https://www.twilio.com/fr/blog/regulatory-bundle-twilio-france (15/12/2020, probablement obsolète depuis la réforme ARCEP de 2023, voir §3) |
| Mobile et 09 | Adresse en France métropolitaine | Idem | ✅ guidelines FR |
| Numéro gratuit 08 | **Non disponible** | Adresse dans l'EEE | ✅ guidelines FR |
| Délai de validation | « jusqu'à 3 jours » (blog 2020) ; « 48 heures ouvrées » (article développeur Twilio cité par recherche) ; « 2 à 5 jours ouvrés » (revendeur) | Idem | 🟡 Twilio ne donne pas de délai officiel sur la page FR ❌ |

Points spécifiques au projet :
- **Fondateur sans société :** il peut obtenir un bundle « Individual » avec un passeport ou une CNI et un justificatif d'adresse française. Cela suffit pour un numéro de **développement ou de démo** à son nom ✅. Pour la production, le titulaire réel du numéro doit être identifié (voir ci-dessous).
- **Modèle SaaS (un numéro par artisan) :** Twilio définit l'« End-User » comme la personne ou l'entreprise qui répond aux appels (https://www.twilio.com/docs/phone-numbers/regulatory/api/end-users.md). Il faut donc logiquement **un bundle par artisan**, à son nom. Twilio propose dans la console un profil « ISV / Reseller » 🟡. Aucune règle Twilio spécifique France ISV n'a été trouvée ❌.
- **Piège artisans :** Twilio demande un **« Extrait K-bis »**. Or un artisan individuel ou micro-entrepreneur n'a souvent **pas de K-bis**. Depuis le 1er janvier 2023, il dispose d'un **extrait RNE** (INPI), qui remplace l'extrait D1 du Répertoire des métiers. Sources : 🟡 https://jurixa.fr/blog/chambre-metiers-extrait-kbis-rne-2026/ et https://www.ffbatiment.fr/actualites-batiment/actualite-ba/activite-de-l-entreprise-artisans-l-inpi-un-nouvel-interlocuteur. **On ne sait pas si Twilio accepte l'extrait RNE ou l'avis de situation SIRENE** ❌. C'est à tester avec le premier artisan pilote, ou à demander au support Twilio.
- **Disponibilité de numéros en +33 4 (zone Annecy et Chambéry : 04 50 et 04 79) dans le stock Twilio :** ❌ non vérifiable sans compte. La recherche de numéros se fait dans la console.

#### 1.4 Restrictions SMS France (Twilio) ✅
Source : https://www.twilio.com/en-us/guidelines/fr/sms
- Sender alphanumérique : **pas de pré-enregistrement**, sender dynamique supporté, **requis pour l'A2P**.
- Éviter les noms génériques (« SMS », « Info », « Verify »…), fortement bloqués. Les caractères spéciaux sont interdits.
- Chez **NRJ Mobile et Truphone**, le sender est remplacé par un short code aléatoire.
- Long code international : non supporté par les opérateurs, l'identifiant est réécrit. Les opérateurs FR n'acceptent pas de sender numérique venant de l'étranger.
- SMS vers un fixe : impossible (erreur 21614, non facturé).
- Marketing : STOP, HELP, etc. en français obligatoires. Envoi **du lundi au samedi de 08:00 à 21:30** uniquement, jamais le dimanche ni les jours fériés. **Les SMS transactionnels** (confirmations, notifications) **sont exemptés** de ces horaires.
- Le lien web est accepté comme moyen d'opt-out. Utiliser un numéro mobile comme canal d'opt-out est interdit.
- Loi du 1er juillet 2025 : SMS interdit pour proposer des travaux de rénovation énergétique, d'énergies renouvelables ou d'adaptation du logement. **C'est pertinent pour des artisans du bâtiment :** les SMS doivent rester strictement transactionnels.
- Compte d'essai Twilio : **pas de sender alphanumérique**, préfixe « Sent from a Twilio Trial account », 1 seul numéro, appels et SMS **uniquement vers des numéros vérifiés**. Source ✅ https://www.twilio.com/docs/usage/trials.

---

### 2. Autres fournisseurs SIP / CPaaS

#### 2.1 Tableau comparatif

| Fournisseur | Numéro FR (mois) | Entrant | Sortant vers mobile FR | SMS FR | Compatibilité Vapi / Retell / LiveKit | Justificatifs | Délai |
|---|---|---|---|---|---|---|---|
| **Twilio** (US, avec régions UE) | 1,35 $ (local) ✅ | 0,010 $/min (Programmable Voice), 0,006 $/min (SIP trunk) ✅ | 0,0404 $/min (Voice), 0,0364 $/min (trunk), origine EEE ✅ | 0,0798 $ ✅ | **Import natif dans Vapi et Retell.** LiveKit : connecteur Twilio ou Elastic SIP ✅ | Voir §1.3 | 48 h à 3 j 🟡 |
| **Zadarma** (siège UE, Espagne et Chypre 🟡) | **04 : 4 €/mois, ou 2 €/mois en engagement annuel**, sans frais d'installation. 09 et 07 : même tarif ✅ | **Gratuit** (sauf numéros verts) ✅ | 0,033 €/min (Standard) ou 0,027 €/min (Économique). Une 2e grille, non expliquée, affiche 0,18 €/min 🟡 | Prix FR non trouvé ❌ | **Guide officiel Vapi** (BYO SIP, renvoi vers `NUM@sip.eu.vapi.ai`) ✅. Retell le cite comme compatible 🟡. Nombreux retours d'échecs en entrant sur les forums Vapi 🟡 | Pièce d'identité (recto-verso) et adresse actuelle, **ou** document d'immatriculation de la société ✅ | « Immédiat après vérification » ✅ |
| **OVHcloud Telecom** (FR, hébergement en France 🟡) | Numéro : 1 €/mois ✅ (FAQ). Trunk SIP : **4 €/mois par canal**, + 9,99 € d'installation, entrant inclus. Forfait illimité : 19,99 €/mois par canal ✅ | Inclus ✅ | Tarif à la minute non affiché ❌ (forum : 0,08 €/min 🟡) | **0,06 €** (pack de 100), 0,058 € (pack de 1 000) ✅. Sender alphanumérique validé sous ~72 h avec justificatif ✅ | **Incompatible en direct :** les lignes OVH exigent un **SIP REGISTER**, que Vapi BYO SIP n'envoie pas 🟡 et que LiveKit ne supporte pas ✅. Il faut un **SBC ou un PBX intermédiaire** (Asterisk, FreeSWITCH, Cloudonix, jambonz) | Non trouvé : OVH vise les professionnels, SIRET requis ? ❌ | ❌ |
| **Telnyx** (US, présence UE) | « à partir de 1 $/mois » (sans détail FR) ✅. La page FR liste les zones 1, 2 et 3, pas le 04 🟡 | Tarif FR non publié en clair ❌ (Vapi affiche 0,0055 $/min, générique) | ❌. Un forum Reddit le juge « cher » vers les mobiles FR 🟡 | Sender alphanumérique sans enregistrement ✅. Prix FR ❌ | Guide Vapi et guide Telnyx pour Vapi ✅. Retell et LiveKit listés ✅ | Adresse en France + justificatif de moins de 3 mois. **Présence physique en France requise.** Société : registre et SIREN/SIRET ✅ | Non précisé (72 h pour le 08) ✅ |
| **Plivo** (US) | Non affiché | **Entrant France « Not supported »** ✅ | 0,0426 à 0,0495 $/min (EEE) ✅ | 0,0664 à 0,0785 $ ✅ | — | — | **Écarté** : pas d'entrant FR |
| **Vonage** (US / UK) | Grille dynamique, non lisible ❌ | Facturé à la seconde ✅ | ❌ | ❌ | **Import natif dans Vapi** 🟡. Guide Retell ✅ | Non trouvé ❌ | ❌. Les numéros virtuels FR seraient « uniquement P2P » 🟡 |
| **Brevo** (FR), SMS seul | — | — | — | ~**0,045 €/SMS** (4,5 crédits) 🟡 | API REST | ❌ | — |
| **AllMySMS** (FR), SMS seul | — | — | — | ~0,045 €/SMS 🟡 | API REST | ❌ | — |
| **Keyyo** | Non étudié ❌ | | | | | | |

Sources du tableau (toutes consultées le 2026-11-06) :
- Zadarma : https://zadarma.com/fr/tarifs/numeros/france/ ; https://zadarma.com/fr/tarifs/appels/ ; https://docs.vapi.ai/advanced/sip/zadarma ; forums https://vapi.ai/community/m/1422572293078515722 et https://vapi.ai/community/m/1387081596628373564.
- OVHcloud : https://www.ovhcloud.com/fr/phone/sip-trunk/ ; https://docs.ovhcloud.com/fr/guides/web-cloud/phone-and-fax/voip/faq-voip (numéro à 1 € HT/mois, ligne SIP « enregistrée sur un seul appareil ») ; https://www.ovhcloud.com/fr/sms/ ; https://docs.ovhcloud.com/fr/guides/web-cloud/messaging/sms/sms-senders ; forum 🟡 https://community.ovhcloud.com/t/redirection-voip-vers-mobile-existant/17667 ; REGISTER et Vapi 🟡 https://support.vapi.ai/t/33097369/byo-sip-trunk-sipregisterplan-not-sending-register-ovh-retur ; LiveKit sans REGISTER ✅ https://docs.livekit.io/sip/.
- Telnyx : https://telnyx.com/phone-numbers/france ; https://support.telnyx.com/en/articles/1311445-france-did-requirements ; https://support.telnyx.com/en/articles/6531603-france-sms-guidelines ; https://support.telnyx.com/en/articles/12538402-telnyx-vapi-integration.
- Plivo : https://www.plivo.com/voice/pricing/fr/ ; https://www.plivo.com/sms/pricing/fr/.
- Vonage : https://www.vonage.com/communications-apis/voice/pricing/ ; https://api.support.vonage.com/hc/en-us/articles/20052470114076-France-Voice-Features-and-Restrictions.
- Brevo 🟡 : https://getkanal.com/fr/blog/brevo-prix (relevé du 24/10/2026).
- AllMySMS 🟡 : https://digitiz.fr/logiciels-envoyer-sms-en-masse/.

#### 2.2 Compatibilité des plateformes d'agents vocaux

| Plateforme | Mode d'intégration | Authentification SIP | REGISTER vers l'opérateur | Transfert | Coût téléphonie propre | Source |
|---|---|---|---|---|---|---|
| **Vapi** | Import natif Twilio (et Vonage, Telnyx) ; BYO SIP trunk | Digest (`outboundAuthenticationPlan`) ou liste d'IP (déconseillée sauf URI dédiée) | Non documenté. **Non envoyé** selon le forum | `transferCall` vers numéro ou SIP URI (REFER) | Transport SIP et web gratuit. Hébergement **0,05 $/min**. Numéro importé facturé par l'opérateur. **Région UE (`sip.eu.vapi.ai`) uniquement avec le Premier Success Package** | ✅ https://docs.vapi.ai/advanced/sip/sip-trunk ; ✅ https://vapi.ai/pricing |
| **Retell** | Elastic SIP trunking (recommandé) ou dial-to-SIP-URI | Login/mot de passe, liste d'IP, TLS, mTLS | Pas de REGISTER documenté ✅ (un guide tiers mentionne un mode « registration » en sortant 🟡) | Cold transfer par REFER (l'opérateur doit l'autoriser) | **Aucun frais pour SIP ou téléphonie custom.** Numéro Retell à 2 $/mois (la France figure dans le sélecteur de pays) | ✅ https://docs.retellai.com/deploy/custom-telephony ; ✅ https://www.retellai.com/pricing |
| **LiveKit** | Trunks SIP entrant et sortant, connecteur Twilio | Login/mot de passe (si l'opérateur le supporte ; **pas avec Twilio Elastic SIP**) ou liste d'IP | **Non supporté** ✅ | REFER (cold) et warm transfer | SIP tiers : 1 000 min incluses (Build), puis 0,004 $/min (Ship). Numéros LiveKit **US uniquement** | ✅ https://docs.livekit.io/sip/ ; ✅ https://docs.livekit.io/telephony/accepting-calls/inbound-trunk.md ; ✅ https://livekit.com/pricing |
| **ElevenLabs** | Non étudié ❌ (import Twilio et SIP annoncés, non vérifiés ici) | | | | | |

---

### 3. Réglementation française

| Sujet | Règle | Statut / source |
|---|---|---|
| **Numéros géographiques 01 à 05** | Depuis le **1er janvier 2023**, tout numéro fixe peut être utilisé sur l'ensemble d'un même territoire (la métropole, ou chaque DROM) **sans contrainte d'implantation géographique** (« numéros polyvalents »). Un 04 peut donc être attribué à un utilisateur de Savoie, mais aussi d'ailleurs en métropole. Ce sont les fournisseurs qui peuvent encore imposer leur propre règle (voir le blog Twilio de 2020) | ✅ https://www.arcep.fr/la-regulation/grands-dossiers-thematiques-transverses/la-numerotation.html (mise à jour 14/09/2026) |
| **Numéros 09** | Plage polyvalente. **0937 à 0939** : échanges avec une plateforme technique (messagerie entreprise-client, attribution de très courte durée). **09475 à 09479, 0948, 0949** : « polyvalents vérifiés », seuls utilisables comme identifiant par les systèmes d'appels ou de messages automatisés | ✅ ARCEP (même page) |
| **06 / 07** | Réservés aux services de communication **interpersonnelle**. Les systèmes automatisés ne peuvent pas utiliser de 06/07 (ni la plupart des 01 à 05 et 09) comme identifiant d'appelant. Durée d'usage minimale de 72 h | 🟡 https://alloforfait.fr/?p=106982 (06/09/2022, décision ARCEP du 05/09/2022) ; ✅ cohérent avec Twilio (« A2P prohibited » sur mobile) |
| **Sous-allocation** | Interdite sur les numéros géographiques depuis 2023 (le titulaire doit être l'utilisateur final, sauf opérateur déclaré) | 🟡 https://www.plushcap.com/content/bandwidth/blog/how-to-navigate-changing-number-regulations-in-france (Bandwidth, 16/11/2022). Le texte ARCEP n'a pas été vérifié ❌ |
| **Identification du titulaire** | Tous les fournisseurs étudiés exigent identité et adresse (Twilio, Telnyx, Zadarma). Article exact du CPCE ou du plan de numérotation : non retrouvé ❌ | ✅ pages des fournisseurs |
| **Authentification de l'appelant (MAN / anti-spoofing)** | Décision ARCEP **2025-2215** (publiée le 02/12/2025) : renforce l'authentification du numéro appelant. Mesures applicables pour l'essentiel au **1er janvier 2026**. Interdiction pour les appels venant de l'international d'afficher un 01 à 05 ou un 09 non authentifié | ✅ ARCEP (même page). Effet concret sur le CLI présenté lors d'un transfert : ❌ non vérifié |
| **Démarchage** | Non concerné par les appels entrants. En revanche, la loi du 30/06/2025 interdit tout démarchage (y compris par SMS) pour la rénovation énergétique. Les SMS doivent rester transactionnels | ✅ Twilio SMS guidelines ; ✅ ARCEP |
| **SMS A2P : mention STOP** | Obligatoire pour la **prospection** (art. L34-5 CPCE). Les SMS **transactionnels** en sont exemptés selon les éditeurs (pas de texte officiel trouvé) | 🟡 https://donneespersonnelles.fr/sms-marketing-rgpd ; https://www.smsmode.com/en/stop-sms-tour-dhorizon/ |
| **SMS : horaires** | Marketing : du lundi au samedi, de 08:00 à 21:30 selon Twilio ; « 8 h à 20 h » selon d'autres éditeurs. Ni dimanche ni jours fériés. Transactionnel : aucune restriction | ✅ Twilio ; 🟡 éditeurs. **Texte AF2M non consulté** ❌ |
| **SMS : sender ID** | Alphanumérique, 11 caractères maximum, **unidirectionnel** (pas de réponse possible). Pas d'enregistrement chez Twilio et Telnyx. Validation sous ~72 h avec justificatif chez OVH | ✅ Twilio, Telnyx (https://developers.telnyx.com/docs/messaging/messages/alphanumeric-sender-id), OVH |

#### 3.1 Renvoi d'appel conditionnel côté opérateur mobile (l'artisan garde son numéro)

| Condition | Activer | Annuler | Vérifier |
|---|---|---|---|
| Occupé | `**67*NUMERO#` | `##67#` | `*#67#` |
| Non-réponse | `**61*NUMERO#`, ou `**61*NUMERO**20#` pour fixer le délai (5 à 30 s, 20 s par défaut sur plusieurs réseaux) | `##61#` | `*#61#` |
| Injoignable (éteint ou hors réseau) | `**62*NUMERO#` | `##62#` | `*#62#` |
| Les 3 conditions | `**004*NUMERO#` | `##004#` | — |

- Codes standard ETSI TS 122 030 🟡 : https://selectra.info/telecom/actualites/marche/renvoi-conditionnel-occupe-absent-injoignable (11/09/2026).
- **Coût pour l'artisan :** l'appelant paie le tronçon jusqu'au mobile de l'artisan, et **l'artisan paie le 2e tronçon** au tarif de son forfait vers la destination 🟡 (Selectra).
- **Free Mobile :** renvoi possible vers 01 à 05, 09, 06 et 07, « selon la destination, le renvoi entraîne une facturation » ✅ https://assistance.free.fr/articles/1755. Un ancien tarif de 0,05 €/min par appel renvoyé est cité 🟡 (https://www.echosdunet.net/free/aide/transfert-appel). **Coût réel chez Orange, SFR, Bouygues et Free en 2026 : ❌ à vérifier dans chaque brochure.**
- **Orange :** activer un renvoi manuel désactive le renvoi vers la messagerie vocale 🟡 (Selectra).
- Conséquence : **il faut un numéro de destination métropolitain (04 ou 09)**. Les numéros US ou les numéros spéciaux sont exclus ou facturés en international.

---

### 4. Solutions transitoires pour une démo sans société

| Option | Coût | Avantages | Limites | Source |
|---|---|---|---|---|
| **Appel web (WebRTC) depuis le dashboard ou le SDK web** de Vapi ou Retell, ou le playground LiveKit | Transport gratuit chez Vapi (seuls l'hébergement à 0,05 $/min et les modèles sont facturés) | Zéro démarche, idéal pour un démo sur ordinateur ou smartphone chez l'artisan | Ne montre pas le renvoi d'appel réel | ✅ https://vapi.ai/pricing |
| **Numéro US gratuit Vapi** | Numéro gratuit (1 par compte), appels au tarif Vapi | Pas de moyen de paiement requis | **Entrant uniquement, US uniquement.** Appeler un +1 depuis un mobile FR est un appel international (inclus dans certains forfaits FR, à vérifier). **Renvoi `**61*` vers un +1 facturé en international** à l'artisan | ✅ https://docs.vapi.ai/free-telephony |
| **Numéro US Twilio (compte d'essai)** | Crédit d'essai | Rapide | Appels uniquement depuis des numéros vérifiés, pas de sender alphanumérique, préfixe « Trial » sur les SMS. Sortant vers mobile FR avec un identifiant hors EEE : 0,1603 $/min | ✅ https://www.twilio.com/docs/usage/trials ; ✅ page voix FR |
| **Numéro LiveKit gratuit** | 1 numéro US gratuit, 50 min incluses (Build) | — | US uniquement | ✅ https://livekit.com/pricing |
| **Twilio 04 « Individual » au nom du fondateur** | 1,35 $/mois | **Vrai 04**, démo du renvoi réel depuis le mobile d'un artisan test | Compte Twilio payant requis, validation sous 48 h à 3 j. Le numéro est au nom du fondateur, donc à réserver à la démo et au test | ✅ guidelines FR |
| **Zadarma 04 ou 09 au nom du fondateur** (pièce d'identité et adresse) | 4 €/mois | Entrant gratuit, activation rapide | Intégration Vapi capricieuse en entrant (forums) | ✅ / 🟡 voir §2 |

---

### 5. Architecture recommandée et risques techniques

1. Le client appelle le mobile de l'artisan. Si celui-ci est occupé, ne répond pas ou est injoignable, l'opérateur renvoie l'appel (`**004*`) vers le **04 dédié de l'artisan** (Twilio). Ce numéro est importé dans Vapi ou Retell, ce qui permet d'identifier l'artisan par le numéro appelé.
2. L'agent IA qualifie l'appel. Il peut ensuite transférer vers le mobile de l'artisan (sortant vers mobile FR, origine EEE) et envoyer un SMS de confirmation depuis un sender alphanumérique.
3. **⚠️ Risque de boucle :** si l'agent transfère vers le mobile de l'artisan et que celui-ci ne répond toujours pas, le renvoi conditionnel renvoie l'appel vers le 04, donc vers l'agent. Parades possibles (déduites, non sourcées) :
   - transfert « chaud » avec délai d'attente court et retour vers l'agent ;
   - transfert vers un **2e numéro** de l'artisan ;
   - détection de l'appel entrant dont le numéro appelant est le 04 lui-même ;
   - privilégier le rappel de l'artisan (notification SMS ou push) plutôt que le transfert.
4. **Identifiant présenté lors du transfert :** présenter le 04 Twilio (origine EEE, donc 0,0404 $/min). Présenter le numéro du client final pose une question d'authentification de l'appelant (décision ARCEP 2025-2215). Ce point est ❌ non vérifié.
5. **Hébergement des données :** les points de présence UE existent (Vapi `sip.eu.vapi.ai`, mais réservé au Premier Success Package). La localisation des enregistrements et des transcriptions chez Twilio, Retell et Vapi n'a pas été vérifiée ❌. OVHcloud et Zadarma sont des acteurs européens 🟡.

---

### 6. Coûts téléphonie (hors IA vocale)

**Hypothèses :**
- appel entrant de 3 min ;
- mois type : 100 appels de 3 min (300 min entrantes), 100 SMS d'un segment, 1 numéro ;
- variante « avec transfert » : 20 % des appels (20 appels) transférés 2 min vers le mobile de l'artisan, soit 40 min sortantes vers mobile FR.

Ces coûts ne comprennent pas le renvoi facturé à l'artisan par son opérateur, ni la plateforme IA (Vapi : 0,05 $/min d'hébergement, soit 300 × 0,05 = 15 $, hors STT, LLM et TTS ✅ https://vapi.ai/pricing).

| Fournisseur | 1 appel de 3 min | Mois sans transfert | Mois avec transfert | Calcul |
|---|---|---|---|---|
| **Twilio Programmable Voice** (import natif Vapi ou Retell) + SMS Twilio alphanumérique | 0,030 $ = **0,027 €** | 12,33 $ = **11,04 €** | 13,95 $ = **12,49 €** | 1,35 + 300×0,010 + 100×0,0798 (+ 40×0,0404). Un éventuel surcoût « SIP interface » de 0,004 $/min (si la plateforme se connecte en SIP) donnerait +1,20 $/mois ❌ non confirmé |
| **Twilio Elastic SIP Trunking** (Retell, LiveKit, Vapi BYO) + SMS Twilio | 0,018 $ = **0,016 €** | 11,13 $ = **9,97 €** | 12,59 $ = **11,27 €** | 1,35 + 300×0,006 + 7,98 (+ 40×0,0364). LiveKit ajoute 0,004 $/min de SIP tiers au-delà de 1 000 à 5 000 min incluses |
| **Zadarma** (04 au tarif mensuel) + OVH SMS | **0,00 €** (entrant gratuit) | **10,00 €** | **11,32 €** | 4 + 0 + 100×0,06 (+ 40×0,033). Avec engagement annuel : 8,00 € et 9,32 €. Facturation éventuelle du renvoi vers une SIP URI externe ❌ non vérifiée |
| **OVHcloud** trunk 1 canal + numéro + OVH SMS | **0,00 €** (entrant inclus) | **11,00 €** + 9,99 € d'installation + **coût du SBC ou PBX** (VPS non chiffré ❌) | + 40 min × tarif mobile ❌ (forum : 0,08 €/min, soit +3,20 € 🟡) | 4 + 1 + 6. **1 canal = 1 appel simultané.** Un transfert ponté consomme probablement 2 canaux ❌ |
| **Telnyx** | ❌ tarif FR non publié | ≈ 1 $ + minutes ❌ + SMS ❌ | ❌ | Non calculable de façon fiable |
| **Plivo** | n/a | n/a | n/a | Pas d'entrant FR |

**Conclusion chiffrée :** quel que soit le fournisseur, la téléphonie d'un artisan pilote coûte **≈ 10 à 13 € par mois**. Pour 5 artisans pilotes, comptez environ 50 à 65 €/mois, ce qui tient dans le budget de 50 à 150 €. **Le SMS pèse environ 60 % de ce coût** : si les messages contiennent des caractères Unicode, le coût double (2 segments par SMS).

---

### 7. Recommandation

| Phase | Choix | Pourquoi |
|---|---|---|
| **Démo (immédiat, sans société)** | **Appel web Vapi ou Retell** pour la démonstration. Ajouter un **numéro Twilio 04 en bundle « Individual »** au nom du fondateur (passeport et justificatif d'adresse en France) pour montrer le vrai renvoi `**61*` ou `**004*` depuis un mobile test. SMS : sender alphanumérique Twilio (compte payant, sans essai) ou OVH SMS | Zéro société requise. Twilio est l'intégration la plus documentée et la plus native (Vapi et Retell). Coût : < 15 €/mois |
| **Pilote (5 à 10 artisans)** | **Twilio** : un 04 par artisan, avec un **bundle au nom de chaque artisan** (son extrait RNE ou K-bis, à tester). Import natif dans Vapi ou Retell. SMS alphanumérique Twilio, strictement transactionnel, sans caractères Unicode. Prévoir l'anti-boucle du transfert | Fiabilité. Tarifs EEE vers mobile corrects. Bundles gérables par API (Regulatory Compliance v2) |
| **Production** | Créer la société (SIRET) et un profil ISV Twilio. Évaluer **Elastic SIP Trunking** (−40 % sur l'entrant) avec Retell ou LiveKit. Envisager un SMS français (OVH ou Brevo, ~0,045 à 0,06 €) si la facture SMS grossit. Étudier les 09 « plateforme technique » si l'on veut des SMS bidirectionnels | Coûts et conformité. Question ouverte de la sous-allocation : le titulaire réel du numéro doit être l'artisan |

**Plan B :**
1. **Zadarma** (04 ou 09 à 2 ou 4 €/mois, entrant gratuit, pièce d'identité suffisante, intégration Vapi documentée) si Twilio refuse ou retarde les bundles, ou n'a pas de stock 04. Tester l'entrant tôt, car les retours d'échecs en entrant sont nombreux.
2. Si l'on veut un opérateur 100 % français : **OVHcloud trunk SIP** derrière un petit **SBC Asterisk, FreeSWITCH ou jambonz** sur un VPS, qui fait le REGISTER vers OVH puis transmet en SIP à Vapi, Retell ou LiveKit. C'est plus de travail d'exploitation.
3. **Telnyx** en 3e option, une fois ses tarifs FR obtenus via le portail ou le service commercial. Attention : il exige la présence physique en France.

---

### 8. Ce qui n'a pas pu être vérifié (à traiter avant d'investir)

1. Disponibilité de numéros **+33 4 50 ou 04 79** (Annecy, Chambéry) dans le stock Twilio, Telnyx et Zadarma. Zadarma ne liste que Lyon, Grenoble, Marseille, Nice, etc.
2. Exigence actuelle de Twilio d'une adresse **dans la zone** du préfixe géographique : affirmée dans le blog de 2020, absente des guidelines actuelles et contraire à la règle ARCEP de 2023.
3. Acceptation par Twilio de l'**extrait RNE** à la place du K-bis pour les artisans.
4. Prix mensuel d'un numéro mobile 06/07 chez Twilio. Tarifs France de Telnyx et de Vonage.
5. Coût réel du renvoi d'appel conditionnel chez Orange, SFR, Bouygues et Free en 2026 (inclus dans le forfait ou facturé à la minute).
6. Tarif OVH à la minute vers mobile, conditions d'éligibilité OVH (particulier ou SIRET), consommation de canaux lors d'un transfert.
7. Surcoût éventuel « SIP interface » de Twilio quand Vapi ou Retell se connectent à un numéro importé.
8. Texte officiel de l'AF2M ou de la CNIL sur les horaires et sur le STOP pour les SMS transactionnels.
9. Localisation des données (enregistrements, transcriptions) chez Vapi, Retell et Twilio.
10. Effet de la décision ARCEP 2025-2215 sur le numéro présenté lors d'un transfert d'appel.
11. ElevenLabs (agents vocaux), Keyyo et AllMySMS : non étudiés en détail, ou prix tiers seulement.
