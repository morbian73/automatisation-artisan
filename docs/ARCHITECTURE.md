# Architecture technique cible

> Statut : **Proposé** (Phase 0). Les choix de fournisseurs sont détaillés dans les ADR de [decisions/](decisions/).
> Dernière mise à jour : 2026-11-06.

## 1. Principe non négociable

**Le backend est le seul centre de décision.**
L'agent vocal est une interface conversationnelle : il parle, écoute, et **appelle des outils du backend**. Il ne décide **jamais** seul :
- d'un créneau (il ne lit que les créneaux renvoyés par `verifier_disponibilite`) ;
- d'une confirmation (seule la réponse `status: "confirme"` de `reserver_creneau` ou du dispatch autorise à dire « c'est confirmé ») ;
- d'un partenaire, d'une commission, d'un prix.

Conséquences concrètes :
- Le prompt de l'agent ne contient **aucune** règle métier calculable (horaires, durées, zones) : il les obtient via les outils.
- Chaque outil renvoie une **phrase suggérée** (`message_agent`) que l'agent peut reformuler, et un **état** strict que l'agent doit respecter.
- Toute réponse d'outil en erreur ou hors délai ⇒ l'agent bascule en **prise de message** (jamais d'improvisation).

## 2. Vue d'ensemble des composants

```mermaid
flowchart LR
    subgraph Externe
        C[Client final<br/>téléphone]
        ART[Artisan<br/>mobile]
        PART[Partenaire<br/>mobile]
        GCAL[(Google Calendar API)]
    end

    subgraph Telephonie["Téléphonie (Twilio ou SIP FR)"]
        NUM[Numéro FR / renvoi d'appel]
        SMS[Passerelle SMS]
    end

    subgraph Voix["Fournisseur vocal hébergé (ElevenLabs / Retell)"]
        AG[Agent vocal<br/>STT + LLM + TTS]
    end

    subgraph Plateforme["Notre plateforme (PaaS UE)"]
        API[Backend API<br/>TypeScript / Fastify]
        TOOLS[Module Outils agent<br/>/agent/tools/*]
        DISP[Moteur de dispatch]
        CAL[Service calendrier]
        NOTIF[Service notifications]
        JOBS[File de tâches<br/>pg-boss]
        DB[(PostgreSQL)]
        WEB[Dashboard web<br/>Next.js]
    end

    C -- appel --> NUM --> AG
    AG -- "appels d'outils (HTTPS signé)" --> TOOLS
    AG -- "webhooks fin d'appel" --> API
    TOOLS --> CAL --> GCAL
    TOOLS --> DISP
    DISP --> JOBS
    API --> DB
    TOOLS --> DB
    DISP --> DB
    JOBS --> NOTIF --> SMS
    SMS --> C & ART & PART
    AG -- transfert --> ART
    WEB --> API
    ART -- navigateur --> WEB
    PART -- lien mission --> WEB
```

## 3. Responsabilités

| Composant | Fait | Ne fait pas |
|---|---|---|
| **Téléphonie** | Numéro français, renvoi d'appel, transfert vers l'artisan, envoi de SMS. | Aucune logique métier. |
| **Agent vocal** | Accueil, compréhension, collecte, reformulation, appels d'outils, transfert, fin d'appel. | Calcul de créneau, confirmation sans réponse backend, choix de partenaire, stockage durable. |
| **Module Outils agent** | Point d'entrée unique de l'agent ; authentifie l'appel (secret/signature), valide les entrées (schémas Zod), renvoie `état + message_agent`. | Pas d'accès direct de l'agent à la BDD. |
| **Service calendrier** | Calcule les créneaux libres (horaires − événements Google − tampons), réserve avec verrou, crée l'événement. | — |
| **Moteur de dispatch** | Sélectionne, ordonne et sollicite les partenaires ; gère délais et passage au suivant ; enregistre mission et commission. | Aucun paiement automatique (hors périmètre). |
| **Service notifications** | SMS / e-mail aux clients, artisans, partenaires ; rappels. | — |
| **File de tâches (pg-boss)** | Délais d'attente des partenaires, rappels, relances, traitements post-appel. Stockée dans PostgreSQL : pas de Redis à opérer. | — |
| **Dashboard** | Interfaces artisan, partenaire (lien mission) et admin. | Aucune règle métier côté navigateur. |
| **PostgreSQL** | Source de vérité unique. | — |

`n8n` n'est **pas** retenu pour le MVP : les workflows sont simples et doivent rester testables dans le code. Il pourra servir plus tard pour des automatisations non critiques.

## 4. Flux d'un appel entrant

```mermaid
sequenceDiagram
    autonumber
    participant Cl as Client
    participant Tel as Téléphonie
    participant Ag as Agent vocal
    participant Out as Backend /agent/tools
    participant Cal as Service calendrier
    participant G as Google Calendar
    participant N as Notifications

    Cl->>Tel: Appelle le numéro de l'artisan
    Tel->>Ag: Route l'appel (numéro → assistant)
    Ag->>Out: debut_appel(numero_appele, numero_appelant)
    Out-->>Ag: contexte (entreprise, métier, catégories, message d'accueil)
    Ag->>Cl: « Bonjour, assistant virtuel de l'entreprise X… »
    Cl->>Ag: Décrit son problème
    Ag->>Out: qualifier_demande(description, réponses)
    Out-->>Ag: catégorie, urgence, questions manquantes
    Ag->>Out: verifier_zone(adresse)
    Out-->>Ag: dans_zone = true
    Ag->>Out: verifier_disponibilite(categorie, preferences)
    Out->>Cal: calculer créneaux
    Cal->>G: freebusy
    G-->>Cal: occupé
    Cal-->>Out: 3 créneaux + jetons de réservation
    Out-->>Ag: créneaux proposables
    Ag->>Cl: Propose les créneaux
    Cl->>Ag: Choisit le créneau 2
    Ag->>Out: reserver_creneau(jeton_creneau_2, client)
    Out->>Cal: verrou + revérification + création événement
    Cal->>G: events.insert
    Out-->>Ag: status = confirme
    Ag->>Cl: « C'est confirmé pour mardi 14 h »
    Ag->>Out: fin_appel (webhook, transcription, résumé)
    Out->>N: SMS client + notification artisan
```

Si `verifier_disponibilite` ne renvoie aucun créneau acceptable → `chercher_partenaire` (voir [MOTEUR_DISPATCH.md](MOTEUR_DISPATCH.md)). Si un outil échoue → `prendre_message`.

## 5. Sécurité

- **Authentification des outils** : secret partagé dans un en-tête + vérification de signature HMAC quand le fournisseur la propose ; liste blanche d'IP si disponible.
- **Idempotence** : chaque appel d'outil porte `call_id` + `tool_call_id` ; une réservation rejouée renvoie le même résultat, sans doublon.
- **Jetons de créneau** : `verifier_disponibilite` renvoie des jetons opaques signés et expirant au bout de 10 min. L'agent ne peut pas inventer un horaire.
- **Secrets** : uniquement en variables d'environnement ([.env.example](../.env.example)) ; jetons Google chiffrés en base (AES-256-GCM, clé hors BDD).
- **Multi-entreprise** : chaque requête est filtrée par `entreprise_id` ; tests dédiés d'isolation.
- **Liens partenaires** : jetons à usage unique, expirant, sans authentification lourde.
- **Journalisation** : pas de données personnelles en clair dans les logs (masquage du téléphone et de l'adresse).

## 6. Organisation du code (cible)

```
backend/        API Fastify, modules : agent-tools, calendrier, dispatch, notifications, auth, admin
frontend/       Next.js : espace artisan, page mission partenaire, admin
voice-agent/    Prompts versionnés, définition des outils (JSON), config fournisseur exportée
infra/          docker-compose (Postgres local), config du déploiement PaaS
tests/          Scénarios d'appels simulés (texte), jeux de données
```

Monorepo **pnpm workspaces**, avec un package partagé `shared/` (types et schémas Zod des outils) qui sera créé en Phase 1.

## 7. Choix techniques proposés (résumé)

| Sujet | Proposition | ADR |
|---|---|---|
| Langage | TypeScript (Node.js 22 LTS) | [0001](decisions/0001-langage-backend.md) |
| Fournisseur vocal | ElevenLabs Agents (plan B : Retell), via une couche d'adaptation | [0002](decisions/0002-fournisseur-vocal.md) |
| Téléphonie et SMS | Twilio : un 04 par artisan + renvoi conditionnel depuis son mobile ; SMS en sender alphanumérique | [0003](decisions/0003-telephonie.md) |
| Briques open source | Liste fermée (Fastify, Zod, Prisma, pg-boss, Luxon, Better Auth, shadcn/ui…) | [0012](decisions/0012-briques-open-source.md) |
| Calendrier | Google Calendar API en direct | [0004](decisions/0004-calendrier.md) |
| Hébergement | PaaS en UE | [0005](decisions/0005-hebergement.md) |
| ORM / BDD | PostgreSQL 16 + Prisma | [0001](decisions/0001-langage-backend.md) |
| Tâches différées | pg-boss (sur PostgreSQL) | [0001](decisions/0001-langage-backend.md) |

## 8. Environnements

- **local** : Postgres via docker-compose ; tunnel HTTPS (ngrok ou cloudflared) pour que le fournisseur vocal joigne les outils.
- **staging** : PaaS UE, numéro de test, agenda Google de test.
- **production** : PaaS UE, sauvegardes quotidiennes de la BDD, supervision des erreurs (Sentry région UE ou équivalent).
