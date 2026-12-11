# Modèle de données (PostgreSQL)

> Statut : **Proposé**. PostgreSQL 16, gestion via Prisma (migrations versionnées). Les noms de tables et de colonnes sont en français et en `snake_case`.
> Conventions : clés primaires `uuid` (v7), `cree_le` / `modifie_le` en `timestamptz` (stockage UTC, affichage `Europe/Paris`), suppression logique (`supprime_le`) pour les entités métier, multi-entreprise strict par `entreprise_id`.

> **Écarts constatés à l'implémentation (novembre 2026)** — le schéma réel est `backend/prisma/schema.prisma` :
> - `rendez_vous` n'a pas de colonne `plage` : la contrainte `EXCLUDE` porte sur `tstzrange(debut, fin)` ;
> - tables ajoutées : `agenda_local_evenements` (faux Google Agenda), `liens_connexion`, `sessions` ;
> - `appels.issue` accepte aussi `hors_zone` ; `partenariats.statut` accepte aussi `refuse` ; `sollicitations.reponse` accepte aussi `annulee` ;
> - `commissions` : `montant_ht_eur` et `montant_eur` ; `missions` : fenêtre souhaitée, échéance globale, `rendez_vous_id`.

## 1. Entités

| Table | Rôle |
|---|---|
| `entreprises` | Client SaaS (artisan solo ou société). Raison sociale, SIRET, offre, paramètres. |
| `utilisateurs` | Comptes de connexion au dashboard (rôle : `proprietaire`, `membre`, `admin_plateforme`). |
| `artisans` | Personnes qui interviennent (avec un agenda). Une entreprise solo = 1 artisan. |
| `metiers` | Référentiel : plomberie, chauffage, électricité… |
| `categories_intervention` | Référentiel par métier : `fuite`, `chauffe_eau`… avec durée par défaut et règles d'urgence. |
| `artisan_categories` | Catégories (spécialités) réalisées par un artisan, avec durée personnalisée possible. |
| `zones_intervention` | Zone d'un artisan : liste de communes (code INSEE) et/ou centre + rayon km. |
| `horaires_travail` | Plages hebdomadaires par artisan (jour, début, fin). |
| `indisponibilites` | Congés, absences ponctuelles. |
| `connexions_calendrier` | Lien OAuth Google : agenda cible, jetons **chiffrés**, état. |
| `numeros_telephone` | Numéros attribués (E.164), fournisseur, entreprise liée, ID de l'assistant vocal. |
| `parametres_assistant` | Nom affiché, message d'accueil, numéro de transfert, options (transfert, partenaires, rappels). |
| `clients` | Clients finaux d'une entreprise (nom, téléphone, adresses). |
| `appels` | Un appel entrant : horodatages, durée, issue, coût, transcription, résumé, ID fournisseur. |
| `appel_outils` | Journal de chaque appel d'outil (nom, entrée, sortie, latence) pour le débogage et l'idempotence. |
| `demandes` | Besoin qualifié issu d'un appel : catégorie, urgence, description, adresse, statut. |
| `rendez_vous` | Créneau réservé chez un artisan (lié à Google Agenda). |
| `interventions` | Réalisation effective d'un RDV (statut, montant HT déclaré). |
| `partenariats` | Relation acceptée entre deux entreprises : taux de commission, priorité, statut. |
| `invitations_inscription` | Invitation privée par mobile, unique par apporteur et mobile. Le mobile est une donnée personnelle. L'offre fixe taux et priorité. Le jeton et le code sont stockés sous forme d'empreintes dans cette table. Les messages fictifs de développement restent lisibles localement. Suppression par la purge plus de 24 h après expiration. |
| `missions` | Demande transmise à un partenaire (missions transmises / reçues). |
| `sollicitations` | Chaque proposition d'une mission à un partenaire (ordre, délai, réponse). |
| `mission_evenements` | Journal immuable des transitions de mission. |
| `commissions` | Commission d'apport d'affaires liée à une mission : montant, statut. |
| `notifications` | SMS / e-mails envoyés : destinataire, modèle, statut de livraison, coût. |
| `journal_audit` | Actions sensibles (connexion, export, suppression, modification de paramètres). |

## 2. Diagramme entité-relation

```mermaid
erDiagram
    entreprises ||--o{ utilisateurs : "a"
    entreprises ||--o{ artisans : "emploie"
    entreprises ||--o{ numeros_telephone : "possède"
    entreprises ||--|| parametres_assistant : "configure"
    entreprises ||--o{ clients : "a"
    entreprises ||--o{ appels : "reçoit"
    metiers ||--o{ categories_intervention : "contient"
    artisans ||--o{ artisan_categories : "réalise"
    categories_intervention ||--o{ artisan_categories : "concerne"
    artisans ||--o{ zones_intervention : "couvre"
    artisans ||--o{ horaires_travail : "travaille"
    artisans ||--o{ indisponibilites : "absent"
    artisans ||--o| connexions_calendrier : "synchronise"
    appels ||--o{ appel_outils : "journalise"
    appels ||--o| demandes : "produit"
    clients ||--o{ demandes : "formule"
    categories_intervention ||--o{ demandes : "classe"
    demandes ||--o| rendez_vous : "aboutit à"
    artisans ||--o{ rendez_vous : "assure"
    rendez_vous ||--o| interventions : "réalisée par"
    entreprises ||--o{ partenariats : "apporteur"
    entreprises ||--o{ invitations_inscription : "invite par SMS"
    entreprises ||--o{ partenariats : "partenaire"
    demandes ||--o| missions : "transmise"
    partenariats ||--o{ missions : "cadre"
    missions ||--o{ sollicitations : "propose"
    missions ||--o{ mission_evenements : "trace"
    missions ||--o| rendez_vous : "réservé chez partenaire"
    missions ||--o| commissions : "génère"
    entreprises ||--o{ notifications : "envoie"

    entreprises {
        uuid id PK
        text raison_sociale
        text siret
        text offre "essentiel|pro|equipe"
        text fuseau "Europe/Paris"
    }
    artisans {
        uuid id PK
        uuid entreprise_id FK
        text prenom
        text nom
        text telephone_mobile "sensible"
        bool accepte_missions
    }
    clients {
        uuid id PK
        uuid entreprise_id FK
        text nom "sensible"
        text telephone "sensible"
        text adresse "sensible"
        text code_insee
    }
    appels {
        uuid id PK
        uuid entreprise_id FK
        text fournisseur_call_id UK
        text numero_appelant "sensible"
        timestamptz debut
        int duree_s
        text issue "rdv|mission|message|transfert|abandon|hors_sujet|faux_appel|erreur"
        text transcription "sensible"
        jsonb resume
        numeric cout_eur
    }
    demandes {
        uuid id PK
        uuid entreprise_id FK
        uuid client_id FK
        uuid categorie_id FK
        bool urgence
        text description "sensible"
        text statut "nouvelle|rdv_pris|transmise|a_rappeler|cloturee"
        bool consentement_transmission
    }
    rendez_vous {
        uuid id PK
        uuid artisan_id FK
        uuid demande_id FK
        tstzrange plage "EXCLUDE overlap"
        text google_event_id
        text statut "confirme|annule|termine"
    }
    interventions {
        uuid id PK
        uuid rendez_vous_id FK
        text statut "realisee|non_realisee"
        numeric montant_ht_declare
    }
    partenariats {
        uuid id PK
        uuid apporteur_id FK
        uuid partenaire_id FK
        numeric taux_commission
        int priorite
        text statut "invite|actif|suspendu"
    }
    missions {
        uuid id PK
        uuid demande_id FK
        uuid partenariat_id FK
        text statut "recherche|proposee|acceptee|realisee|annulee|echec"
    }
    sollicitations {
        uuid id PK
        uuid mission_id FK
        uuid entreprise_partenaire_id FK
        int rang
        timestamptz expire_le
        text reponse "en_attente|acceptee|refusee|expiree"
        text jeton_hash
    }
    commissions {
        uuid id PK
        uuid mission_id FK
        numeric taux
        numeric montant_eur
        text statut "prevue|due|payee|annulee"
    }
    notifications {
        uuid id PK
        text canal "sms|email"
        text destinataire "sensible"
        text modele
        text statut
    }
```

## 3. Contraintes métier en base

- **Anti double réservation** : `rendez_vous.plage tstzrange` + `EXCLUDE USING gist (artisan_id WITH =, plage WITH &&) WHERE statut = 'confirme'` (extension `btree_gist`). C'est la dernière ligne de défense, en plus du contrôle Google Agenda.
- `missions` : une seule `sollicitation` avec `reponse = 'acceptee'` par mission (index unique partiel).
- `partenariats` : unique (`apporteur_id`, `partenaire_id`) ; `apporteur_id <> partenaire_id`.
- `appels.fournisseur_call_id` unique (webhooks rejoués sans doublon).
- `appel_outils` : unique (`appel_id`, `tool_call_id`) pour l'idempotence.
- Toutes les tables métier portent `entreprise_id`. Prévoir la **Row Level Security** PostgreSQL en option de durcissement (Phase 5).

## 4. Champs sensibles (données personnelles)

| Donnée | Tables | Traitement |
|---|---|---|
| Nom, téléphone, adresse du client | `clients`, `demandes`, `appels.numero_appelant`, `notifications.destinataire` | Accès restreint à l'entreprise ; masquage dans les logs ; durée de conservation : [RGPD_ET_JURIDIQUE.md](RGPD_ET_JURIDIQUE.md). |
| Transcription, description libre | `appels.transcription`, `demandes.description` | Peut contenir des données inattendues (santé, situation familiale) ⇒ purge à 90 jours par défaut, le résumé structuré est conservé. |
| Enregistrement audio | **Non stocké chez nous** au MVP (référence fournisseur seulement si l'option est activée). | Voir ADR 0010. |
| Jetons OAuth Google | `connexions_calendrier` | Chiffrement applicatif AES-256-GCM, clé dans les variables d'environnement. |
| Téléphone de l'artisan | `artisans` | Donnée professionnelle, accès restreint. |
| Jetons de sollicitation | `sollicitations.jeton_hash` | Seul le **hash** est stocké. |
| Montants et commissions | `interventions`, `commissions` | Donnée commerciale confidentielle entre les deux entreprises. |
| Mots de passe | `utilisateurs` | Hash Argon2id, ou authentification déléguée (lien magique / OAuth). |

## 5. Données de référence (seed pilote)

- `metiers` : plomberie, chauffage (actifs) ; électricité, serrurerie, vitrerie (inactifs).
- `categories_intervention` : voir [FLUX_APPEL.md](FLUX_APPEL.md) §4.
- Communes du pilote : celles des agglomérations Grand Chambéry, Grand Lac (Aix-les-Bains) et Grand Annecy, importées depuis l'API Découpage administratif / BAN (codes INSEE).
