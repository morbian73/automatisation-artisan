# Roadmap

> Statut : **Proposé**. Une tâche = une session de travail courte (½ à 1 jour), testable, avec un critère « terminé » vérifiable.
> Règle : on ne commence une tâche que si la précédente est terminée et validée. On coche ici au fur et à mesure.
> Ordre retenu : **démo d'appel de bout en bout → calendrier → partenaires → dashboard → pilote**.
> Correspondance avec le cahier des charges : la Phase 1 du cahier (audit et choix) est couverte par la Phase 0 ; les phases 2 à 6 du cahier correspondent aux phases 1 à 5 ci-dessous, avec en plus une phase transverse « juridique et pilote ».

> **Légende** (mise à jour du 13 novembre 2026, mode autonome) : ✅ terminé · ◐ partiel · ⏸ en attente d'une action du fondateur. Le détail est dans [JOURNAL_AUTONOME.md](JOURNAL_AUTONOME.md). « Testé en simulation » = vérifié avec de faux fournisseurs, pas encore en conditions réelles.

Recette des 10 et 11 décembre 2026 : [matrice des parcours, preuves et prérequis du pilote](RECETTE_LOCALE.md).

## Phase 0 — Préparation (terminée)
- [x] Documentation, audit, comparatifs, ADR.
- [x] **Validation des ADR par le fondateur** (2026-11-06) → statuts passés à « Accepté ».

## Phase 1 — Démo : un appel qui fonctionne de bout en bout (cahier : phase 2)

| ID | Tâche | Terminé quand… |
|---|---|---|
| 1.01 ✅ | Initialiser le monorepo pnpm (backend, frontend vide, shared), TypeScript strict, ESLint, Prettier, Vitest. | `pnpm install && pnpm test && pnpm lint` passent sur un test « hello ». |
| 1.02 ✅ | Postgres local (**embarqué, sans Docker** : ADR 0013) + Prisma + première migration (entreprises, artisans, appels, demandes). | `pnpm db:migrate` crée les tables ; un test d'intégration insère et relit une entreprise. |
| 1.03 ✅ | Backend Fastify minimal : `GET /sante`, configuration via variables d'environnement validées (Zod). | Le serveur démarre ; il refuse de démarrer s'il manque une variable ; test du endpoint. |
| 1.04 ◐ (procédure écrite : [TUNNEL_HTTPS.md](TUNNEL_HTTPS.md) ; test à faire par le fondateur) | Exposer le backend local en HTTPS (tunnel) et documenter la procédure pas à pas. | Une requête depuis l'extérieur atteint `/sante`. |
| 1.05 ◐ (prompt, outils, publication et webhook prêts ; compte à créer : [BRANCHER_ELEVENLABS.md](BRANCHER_ELEVENLABS.md)) | Créer les comptes ElevenLabs et Retell, et un assistant de test (prompt v0 d'accueil) sur chacun ; versionner la config dans `voice-agent/`. | Appel web : l'assistant accueille en français avec l'annonce IA, sur les deux plateformes. |
| 1.05b ⏸ (demande les comptes ElevenLabs et Retell) | Test comparatif de 30 appels en français (accents, bruit, téléphones et adresses dictés) entre ElevenLabs et Retell. | Tableau des résultats (latence, erreurs de transcription) ; ADR 0002 confirmé, ou remplacé par un nouvel ADR si Retell l'emporte. |
| 1.06 ✅ (testé en simulation) | Outil `debut_appel` (données de seed : 1 entreprise de démo) + authentification par secret. | L'assistant dit le nom de l'entreprise de démo ; un test refuse un secret invalide. |
| 1.07 ✅ (testé en simulation ; appel réel à faire) | Outils `qualifier_demande` + `prendre_message` (sans calendrier). | Scénarios N3, P4, P10 réussis en appel réel ; la demande apparaît en base. |
| 1.08 ✅ (webhook ElevenLabs signé testé localement ; livraison réelle à vérifier) | Webhook de fin d'appel : stockage de la transcription + génération du résumé structuré. | Après un appel, `appels.resume` contient catégorie, urgence, coordonnées et issue. |
| 1.09 ✅ (faux SMS / faux e-mail) | Notification artisan par SMS (résumé court) et par e-mail. | L'artisan de démo reçoit le SMS moins d'1 min après l'appel. |
| 1.10 ⏸ (demande un compte Twilio et un numéro) | Numéro 04 Twilio au nom du fondateur (bundle « Particulier ») importé dans l'agent ; renvoi conditionnel testé depuis un mobile ; scénario anti-boucle vérifié. | Appel vers le mobile test (sans réponse) → renvoi → accueil → message → SMS reçu ; aucune boucle. **🎯 Démo 1 prête.** |
| 1.11 ✅ (testé en simulation) | Détection des urgences + consignes de sécurité (gaz, dégât des eaux). | Scénarios U1, U2 réussis. |
| 1.12 ✅ (27 scénarios, agent scripté ; client simulé par LLM : plus tard, clé d'API nécessaire) | Banc d'appels simulés en texte (client simulé par un LLM) + 6 premiers scénarios. | `pnpm test:appels` rejoue les scénarios et affiche réussite/échec. |

## Phase 2 — Calendrier (cahier : phase 3)

| ID | Tâche | Terminé quand… |
|---|---|---|
| 2.01 ✅ | Tables horaires, indisponibilités, catégories, durées ; seed plomberie/chauffage. | Migration + tests de lecture. |
| 2.02 ✅ | Fonction pure de calcul de créneaux (horaires − occupé − tampon, fuseau Europe/Paris). | Tests unitaires 1 à 4 de [TESTS.md](TESTS.md) au vert. |
| 2.03 ◐ (chiffrement prêt ; OAuth Google à faire avec le fondateur) | OAuth Google Calendar (agenda de test) + stockage chiffré des jetons. | Connexion/déconnexion fonctionnelles ; jetons illisibles en base. |
| 2.04 ◐ (branché sur le faux agenda local ; Google à brancher) | Lecture freebusy Google branchée sur le calcul de créneaux. | Un événement créé à la main dans Google disparaît des créneaux proposés. |
| 2.05 ✅ | Outil `verifier_disponibilite` avec jetons de créneau signés. | Scénario N1 : l'agent propose de vrais créneaux. |
| 2.06 ✅ (événement créé dans le faux agenda) | Outil `reserver_creneau` : verrou + revérification + contrainte EXCLUDE + création de l'événement Google. | Test de concurrence (1 succès, 1 échec) ; l'événement apparaît dans Google. |
| 2.07 ✅ (faux géocodeur par défaut ; Géoplateforme disponible) | Outil `verifier_zone` (API Adresse / BAN + communes du pilote). | Scénario P2 (Lyon) refusé ; Chambéry accepté. |
| 2.08 ✅ (faux SMS) | SMS de confirmation au client après `confirme` uniquement. | Scénarios N1, N4. Si le SMS échoue, le créneau reste confirmé et l’assistant ne promet pas d’envoi. |
| 2.09 ✅ | `chercher_rdv_client` + `annuler_rdv` + déplacement. | Scénario N5 et annulation tardive : créneau maintenu et message transmis à l’artisan. |
| 2.10 ✅ (logique testée avec horloge simulée) | Rappel SMS la veille (pg-boss). | Rappel reçu à 18 h la veille. Après une panne SMS, un seul rappel part même si deux relances arrivent en même temps. **🎯 Démo 2 : réservation réelle.** |

## Phase 3 — Réseau de partenaires (cahier : phase 4)

| ID | Tâche | Terminé quand… |
|---|---|---|
| 3.01 ✅ | Tables partenariats, missions, sollicitations, événements, commissions. | Migration + contraintes testées. |
| 3.02 ✅ (fonctions testées ; routes HTTP avec le dashboard, Phase 4) | Invitation et acceptation d'un partenariat (API, sans interface). | Test : invitation → acceptation → partenariat actif. |
| 3.03 ✅ | Filtrage des candidats F1–F7 (fonction pure). | Tests unitaires de chaque critère. |
| 3.04 ✅ | Score et ordre de sollicitation. | Tests unitaires de l'ordre. |
| 3.05 ✅ (faux SMS) | Outil `chercher_partenaire`, priorité à l'artisan appelé, création de la mission et première sollicitation par SMS. | N6 jusqu'au SMS fictif du partenaire. Aucun envoi si l'artisan a une place ou si la demande est réservée. Même en simultané, une seule voie aboutit (réservation directe ou transmission). |
| 3.06 ✅ (page servie par le backend ; RDV dans le faux agenda) | Page mission `/m/{jeton}` (accepter/refuser) avec vérification du créneau dans la même transaction. | Acceptation → RDV dans l'agenda du partenaire ; double clic → une seule acceptation. |
| 3.07 ✅ (logique testée avec horloge simulée) | Expiration des délais et passage au suivant (pg-boss). | Test avec horloge simulée : refus / expiration → partenaire suivant → échec final. |
| 3.08 ✅ (faux SMS) | Notifications du client, de l’apporteur et du partenaire. SMS d’échec. | N6, absence de partenaire et clients simultanés. Deux refus successifs avant acceptation, une confirmation par client, commission propre à chaque partenariat. |
| 3.09 ✅ | Outil `etat_mission` et formulations d'attente de l'agent. | Aucune confirmation orale avant `acceptee` (scénario simulé). |
| 3.10 ✅ | Commission : création `prevue`, passage `due` à la déclaration « réalisée + payée ». | Tests de calcul et de transitions. **🎯 Démo 3 : parcours partenaire.** |

## Phase 4 — Dashboard (cahier : phase 5)

| ID | Tâche | Terminé quand… |
|---|---|---|
| 4.01 ◐ (connexion par lien magique faite et testée ; interface provisoire et [démo sans compte](INTERFACES_DEMO.md) disponibles ; migration Next.js restante, ADR 0014) | Next.js + composants UI + authentification par lien magique. | Connexion/déconnexion ; pages protégées. |
| 4.02 ◐ | Inscription et configuration de l'artisan. **Partenaire invité par SMS fictif ✅**. L'activation réelle de Google Agenda et de la ligne téléphonique reste à faire. | [Atelier partenaire](ATELIER_PARTENAIRE.md) de l'invitation à la première commission. L'inscription autonome comme artisan avec secrétaire reste à valider. |
| 4.03 ✅ (API + page provisoire) | Liste et détail des appels (résumé, transcription, issue). | Données réelles de staging affichées ; filtres fonctionnels. |
| 4.04 ✅ (API + page provisoire) | Demandes en attente (à rappeler) + action « traitée ». | — |
| 4.05 ◐ (liste connectée, vue semaine et déclaration disponibles dans la démo ; vue semaine connectée restante) | RDV (liste + vue semaine). | — |
| 4.06 ✅ (API + page provisoire) | Partenaires : invitations, taux, priorité ; missions données et reçues. | — |
| 4.07 ✅ (API + page provisoire) | Commissions : totaux du mois, passage à « payée ». | — |
| 4.08 ✅ (API + page provisoire) | Paramètres de l'assistant (accueil, transfert, options). | Une modification est prise en compte au prochain appel. |
| 4.09 ◐ (API protégée et aperçu fictif ; écran connecté restant) | Admin : appels en erreur, coûts, entreprises. | — |
| 4.10 ◐ | Responsive mobile (artisan sur chantier). | Démo et tableau connecté vérifiés à 375 px dans Edge. Essai sur téléphone avec un artisan restant. |

## Phase 5 — Juridique, mise en production et pilote (cahier : phase 6)

| ID | Tâche | Terminé quand… |
|---|---|---|
| 5.01 ⏸ (fondateur) | **Recruter 3 artisans testeurs** (plombiers/chauffagistes) à Aix-les-Bains, Chambéry et Annecy, dont au moins 2 qui acceptent d'être partenaires l'un de l'autre. | 3 accords écrits (e-mail) avec date de début. |
| 5.02 ⏸ (fondateur + juriste) | Validation juridique : CGV, DPA, politique de confidentialité, contrat d'apport d'affaires ([RGPD_ET_JURIDIQUE.md](RGPD_ET_JURIDIQUE.md) §10). | Documents relus par un juriste. |
| 5.03 ⏸ (fondateur) | Structure juridique + numéros français définitifs (justificatifs). | Numéros actifs au nom de la société. |
| 5.04 ⏸ (compte hébergeur à créer) | Déploiement PaaS UE (staging + production), sauvegardes, supervision des erreurs. | Restauration d'une sauvegarde testée. |
| 5.05 ✅ | Purges RGPD automatiques. | Test : une transcription de 91 jours est supprimée. |
| 5.06 ◐ | 27 scénarios simulés réussis. 20 appels réels à effectuer. | Critères de passage de [TESTS.md](TESTS.md) §4 atteints. |
| 5.07 | Mise en service chez le 1ᵉʳ artisan (renvoi d'appel), suivi quotidien la 1ʳᵉ semaine. | 1 semaine sans fausse confirmation. |
| 5.08 | Extension aux 3 artisans + réseau partenaires. | — |
| 5.09 | Revue hebdomadaire des métriques ([TESTS.md](TESTS.md) §5) et corrections. | Rapport hebdo produit 4 semaines de suite. |
| 5.10 | Proposition commerciale et premiers abonnements payants. | ≥ 1 artisan payant. |
