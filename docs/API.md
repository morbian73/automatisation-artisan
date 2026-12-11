# API du backend

> Statut : **Proposé**. Les formats exacts (JSON Schema / Zod) seront définis en Phase 1 dans le package partagé `shared/`.
> Toutes les dates sont en ISO 8601 avec fuseau (`2026-11-12T14:00:00+01:00`). Les téléphones sont au format E.164 (`+33612345678`).

## 1. Outils exposés à l'agent vocal

Point d'entrée : `POST /agent/tools/{nom_outil}`. Le fournisseur vocal envoie les arguments de l'outil, ainsi que `call_id` et `tool_call_id`.

**Authentification** : en-tête `X-Agent-Secret` (secret par environnement) + vérification de la signature du fournisseur quand elle existe. Le numéro appelé (`numero_appele`) détermine l'entreprise, jamais un paramètre fourni librement par le LLM.

**Format de réponse commun :**
```json
{
  "etat": "ok | indisponible | hors_zone | erreur | ...",
  "message_agent": "Phrase suggérée à dire au client",
  "donnees": { }
}
```
Délai de réponse cible : **< 1,5 s** (p95). Au-delà de 5 s, l'agent bascule en prise de message.

| Outil | Entrées | Sorties (`donnees`) | États / erreurs possibles |
|---|---|---|---|
| `debut_appel` | `numero_appele`, `numero_appelant?` | `entreprise` (nom, prénom artisan), `metier`, `categories[]`, `message_accueil`, `client_connu?` (prénom, dernier RDV), `transfert_possible` | `ok`, `numero_inconnu` (→ message générique + prise de message), `assistant_desactive` |
| `qualifier_demande` | `description`, `reponses?` (clé/valeur) | `categorie_code`, `urgence` (bool), `niveau_urgence` (`aucune/elevee/danger`), `questions_manquantes[]`, `consignes_securite?` | `ok`, `hors_sujet`, `danger_gaz` (→ consignes + fin, pas de RDV) |
| `verifier_zone` | `adresse_texte` | `adresse_normalisee`, `code_postal`, `commune`, `code_insee`, `dans_zone` (bool), `partenaire_possible` (bool) | `ok`, `hors_zone`, `adresse_introuvable`, `adresse_ambigue` (+ `propositions[]`) |
| `verifier_disponibilite` | `categorie_code`, `urgence`, `preferences?` (jours, matin/après-midi, date_min, date_max) | `creneaux[]` : `{ jeton, debut, fin, libelle_oral }` (3 max) | `ok`, `aucun_creneau` (→ proposer un partenaire), `erreur_calendrier` |
| `reserver_creneau` | `jeton_creneau`, `client` {nom, telephone}, `adresse_normalisee`, `description` | `rendez_vous_id`, `debut`, `fin`, `libelle_oral` | `confirme`, `indisponible` (créneau pris), `mission_en_cours` (demande déjà transmise), `jeton_expire`, `erreur` — **seul `confirme` autorise l'agent à confirmer** |
| `chercher_partenaire` | `preferences`, `client`, `description`, `consentement_transmission: true` | `mission_id`, `delai_estime_min` ou créneaux de l'artisan | `recherche_lancee`, `aucun_partenaire`, `consentement_manquant`, `artisan_disponible`, `deja_reserve`, `erreur_calendrier` ou état de la mission existante |
| `etat_mission` | `mission_id` | `statut`, `partenaire?` (nom entreprise), `debut?`, `fin?` | `acceptee`, `en_cours`, `echec` |
| `transferer_artisan` | `motif` (`urgence/demande_client/autre`) | `numero_transfert`, `message_chuchote?` | `ok`, `hors_horaires_transfert`, `transfert_desactive` |
| `prendre_message` | `client` {nom?, telephone}, `commune?`, `categorie_code?`, `urgence`, `message`, `rappel_souhaite?` | `demande_id`, `delai_rappel_oral` | `ok` |
| `chercher_rdv_client` | (utilise le `numero_appelant`) | `rendez_vous[]` à venir (libellé oral, id) | `ok`, `aucun` |
| `annuler_rdv` | `rendez_vous_id`, `motif?` | — | `annule`, `introuvable`, `trop_tard` (< 2 h, rendez-vous maintenu et demande enregistrée pour notification à l’artisan en fin d’appel) |

Chaque appel d'outil est journalisé dans `appel_outils` (entrée, sortie, latence). Un `tool_call_id` rejoué renvoie la réponse déjà enregistrée (idempotence).

## 2. Webhooks entrants

| Endpoint | Source | Rôle |
|---|---|---|
| `POST /webhooks/voix/{fournisseur}` | Fournisseur vocal | Événements d'appel : début, fin, transcription, résumé, coût. Signature vérifiée. Déclenche la génération du résumé structuré et les notifications. |
| `POST /webhooks/sms/statut` | Fournisseur SMS | Accusés de livraison → `notifications.statut`. |
| `POST /webhooks/sms/entrant` | Fournisseur SMS | Réponses « STOP » et réponses libres des clients. |
| `POST /webhooks/google/calendar` | Google (push notifications, optionnel) | Invalidation du cache de disponibilités. |

Deux notifications de fin signées et identiques reçues en même temps se rattachent au même appel, même si aucun outil ne l’a ouvert. Les notifications à l’artisan sont dédupliquées par canal et destinataire.

## 3. API du dashboard (REST, JSON)

Authentification par session (cookie `httpOnly`). Tout est filtré par l'`entreprise_id` de l'utilisateur.

### Authentification et compte
| Méthode | Endpoint | Rôle |
|---|---|---|
| POST | `/auth/lien-magique` | Envoi d'un lien de connexion par e-mail. |
| GET | `/auth/callback` | Validation du lien → session. |
| POST | `/auth/deconnexion` | — |
| GET / PATCH | `/moi` | Profil utilisateur. |

### Entreprise et paramètres
| Méthode | Endpoint | Rôle |
|---|---|---|
| GET / PATCH | `/entreprise` | Raison sociale, SIRET, métiers. |
| GET / PATCH | `/entreprise/assistant` | Message d'accueil, transfert, options. |
| GET / POST / PATCH / DELETE | `/artisans`, `/artisans/{id}` | Techniciens (offre Équipe). |
| GET / PUT | `/artisans/{id}/horaires` | Horaires hebdomadaires. |
| GET / POST / DELETE | `/artisans/{id}/indisponibilites` | Congés. |
| GET / PUT | `/artisans/{id}/zones` | Communes / rayon. |
| GET / PUT | `/artisans/{id}/categories` | Spécialités et durées. |
| GET | `/calendrier/google/connexion` | Démarre OAuth Google. |
| GET | `/calendrier/google/callback` | Fin OAuth, stocke les jetons chiffrés. |
| DELETE | `/calendrier/google` | Révocation. |

### Activité
| Méthode | Endpoint | Rôle |
|---|---|---|
| GET | `/appels?issue=&urgence=&page=` | Liste des appels. |
| GET | `/appels/{id}` | Détail : résumé, transcription (si encore conservée), outils appelés. |
| GET | `/demandes?statut=a_rappeler` | Demandes en attente. |
| PATCH | `/demandes/{id}` | Marquer traitée, notes. |
| GET | `/rendez-vous?du=&au=` | RDV. |
| PATCH | `/rendez-vous/{id}` | Annuler / déplacer (avec mise à jour de Google). |
| POST | `/rendez-vous/{id}/intervention` | Déclarer réalisée + montant HT. |
| GET | `/clients`, `/clients/{id}` | Fiche client minimale. |

### Réseau et commissions
| Méthode | Endpoint | Rôle |
|---|---|---|
| GET | `/partenariats` | Partenaires actifs / invitations. |
| POST | `/partenariats/invitations` | Entreprise connue par e-mail ou téléphone → invitation au tableau. Mobile français inconnu en exercice local → SMS fictif avec lien privé, `sms_envoye` et date limite. Conflit 409, échec SMS 503. |
| GET | `/partenariats/invitations-sms` | Invitations de l'apporteur connecté, mobile masqué, statut, expiration et taux. |
| POST | `/partenariats/invitations-sms/:id/annuler` | Révoquer son invitation en attente. |
| POST | `/inscription/consulter`, `/inscription/refuser` | Jeton du lien SMS dans le corps. Lire les conditions et le catalogue ou refuser sans créer de compte. Lien invalide, consommé ou expiré → 410. |
| POST | `/inscription/code` | Jeton et e-mail. Code fictif valable 15 minutes. Limite de cinq demandes par adresse et invitation sur 15 minutes, 429 au-delà. |
| POST | `/inscription/accepter` | Jeton, e-mail, code, raison_sociale, prenom, nom, communes (INSEE), categories (codes), jours (1 à 7), debut et fin (HH:mm), urgences et accepte=true. Crée le profil, le partenariat et la session. Profil invalide 400, code ou compte en conflit 409, lien inutilisable 410. |
| POST | `/partenariats/{id}/accepter` · `/refuser` · `/suspendre` | — |
| PATCH | `/partenariats/{id}` | Taux de commission, priorité (accord des deux parties requis pour le taux). |
| GET | `/missions?sens=donnees\|recues` | Historique. |
| GET | `/commissions?statut=&mois=` | Suivi. |
| PATCH | `/commissions/{id}` | Passage à `payee` (saisie manuelle). |

### Page mission partenaire (sans compte)
| Méthode | Endpoint | Rôle |
|---|---|---|
| GET | `/m/{jeton}` | Fiche mission minimisée. |
| POST | `/m/{jeton}/accepter` | Acceptation → vérification du créneau dans la même transaction → `acceptee` ou `creneau_indisponible`. |
| POST | `/m/{jeton}/refuser` | Refus + motif optionnel. |

### Administration plateforme
| Méthode | Endpoint | Rôle |
|---|---|---|
| GET | `/admin/appels?erreur=true` | Appels en erreur. |
| GET | `/admin/couts?mois=` | Coûts par entreprise (voix, téléphonie, SMS). |
| GET / PATCH | `/admin/entreprises/{id}` | Support. |
| GET / PATCH | `/admin/parametres` | Paramètres de dispatch. |

## 4. Codes d'erreur HTTP

| Code | Usage |
|---|---|
| 400 | Entrée invalide (validation Zod) — détail dans `erreurs[]`. |
| 401 / 403 | Non authentifié / ressource d'une autre entreprise. |
| 404 | Introuvable. |
| 409 | Conflit (créneau déjà pris, mission déjà acceptée). |
| 410 | Jeton expiré (créneau, lien de mission). |
| 422 | Règle métier non respectée (hors horaires, hors zone). |
| 429 | Trop de requêtes. |
| 500 / 503 | Erreur interne / dépendance indisponible (Google, SMS). |

Pour `/agent/tools/*`, le backend renvoie **toujours HTTP 200** avec un `etat` explicite (les fournisseurs vocaux gèrent mal les codes d'erreur), sauf en cas d'authentification invalide (401).
