# CAHIER DES CHARGES — SAAS SECRÉTAIRE IA POUR ARTISANS

## 1. Vision du projet

Développer un SaaS B2B destiné initialement aux plombiers indépendants et petites entreprises de plomberie.

Le logiciel fonctionne comme un secrétaire téléphonique IA disponible 24h/24. Il répond aux appels lorsque l'artisan est indisponible, comprend la demande du client, consulte son calendrier et organise automatiquement les rendez-vous.

La différenciation principale : lorsque le plombier est complet, le système recherche un autre artisan partenaire disponible pour réaliser l'intervention.

**Proposition de valeur :**

« Ne perdez plus aucun client parce que vous ne pouvez pas répondre au téléphone ou parce que votre planning est complet. »

## 2. Fonctionnement principal du produit

Le produit fonctionne selon deux étapes successives.

### ÉTAPE 1 — Réservation chez l'artisan initial

1. Un client appelle le plombier.
2. L'assistant IA décroche automatiquement.
3. Il identifie le motif de l'appel : fuite, canalisation bouchée, chauffe-eau, installation, dépannage, devis, etc.
4. Il récupère le nom, le téléphone, l'adresse, la description du problème et les disponibilités du client.
5. Il consulte le calendrier du plombier.
6. Si un créneau est disponible, il le propose au client.
7. Après confirmation du client, il enregistre le rendez-vous.
8. L'artisan reçoit une notification et un résumé de l'appel.

Dans cette situation, le processus s'arrête. Il n'y a aucune recherche de partenaire.

### ÉTAPE 2 — Recherche d'un autre artisan

Si le calendrier du plombier initial ne permet pas de répondre à la demande :

1. L'IA active le moteur de recherche de partenaires.
2. Le système recherche les artisans disponibles dans le réseau.
3. Il filtre selon la disponibilité, la localisation, la spécialité et les conditions d'intervention.
4. Il propose la mission à un partenaire.
5. Le partenaire accepte ou refuse.
6. En cas de refus ou d'absence de réponse, le système contacte le suivant.
7. Une fois l'intervention acceptée, le client reçoit la confirmation.
8. La mission est enregistrée et la commission d'apport d'affaires est suivie.

Si aucun partenaire n'est disponible, l'IA propose une autre date ou organise un rappel.

**Règle fondamentale :** ne jamais confirmer un rendez-vous sans validation réelle du calendrier et de l'acceptation du partenaire.

## 3. Fonctionnalités du MVP

### A. Agent téléphonique IA
- Réception des appels entrants.
- Conversation naturelle en français.
- Compréhension des demandes de plomberie.
- Identification des urgences.
- Collecte des coordonnées.
- Résumé automatique des appels.
- Transfert vers l'artisan si nécessaire.

### B. Gestion du calendrier
- Connexion Google Calendar.
- Consultation des disponibilités.
- Création des rendez-vous.
- Gestion des horaires de travail.
- Durée des interventions selon leur catégorie.
- Prévention des doubles réservations.

### C. Réseau de partenaires
- Création d'un profil artisan.
- Définition des zones d'intervention.
- Définition des spécialités.
- Définition des disponibilités.
- Recherche automatique d'un partenaire.
- Proposition et acceptation des missions.
- Historique des interventions apportées.

### D. Tableau de bord
Chaque artisan doit disposer de son espace personnel avec :
- Appels reçus.
- Résumés des conversations.
- Rendez-vous.
- Demandes en attente.
- Missions transmises à des partenaires.
- Commissions générées.
- Paramètres de son assistant IA.
- Horaires et zones d'intervention.

### E. Notifications
- SMS de confirmation au client.
- Notification à l'artisan.
- Notification au partenaire.
- Alertes pour les demandes urgentes.
- Rappel des rendez-vous.

## 4. Modèle économique

Deux sources de revenus principales :

**1. Abonnement SaaS**

L'artisan paie chaque mois pour accéder à l'assistant téléphonique, au calendrier, au tableau de bord et au réseau.

Hypothèses tarifaires à tester :
- Essentiel : 39 € HT/mois.
- Pro : 69 € HT/mois.
- Équipe : 119 € HT/mois.

Ces prix sont des hypothèses commerciales, pas des tarifs définitifs.

**2. Commission sur les interventions apportées**

Lorsqu'un plombier transmet une intervention à un partenaire et que celle-ci est réalisée et payée, le plombier apporteur reçoit une commission selon les conditions contractuelles.

La plateforme peut éventuellement facturer des frais de mise en relation ou de transaction.

Pour le MVP, commencer par enregistrer les commissions et les missions. Les paiements automatisés viendront plus tard.

## 5. Architecture technique envisagée

### Agent vocal et téléphonie
Solutions à comparer :
- Vapi.
- ElevenLabs.
- Retell AI.
- LiveKit.

Ne pas développer un moteur vocal de zéro.

### Téléphonie
- Twilio ou fournisseur SIP.
- Gestion des appels entrants et transferts.

### Backend
- Node.js ou Python.
- API centrale pour gérer les appels, les artisans, les rendez-vous et les missions.
- Règles métier et moteur de dispatch.

### Base de données
- PostgreSQL.
- Utilisateurs, entreprises, appels, clients, calendriers, interventions, partenaires et commissions.

### Calendrier
- Google Calendar API.
- Éventuellement Cal.com pour les réservations.

### Automatisation
- n8n pour certains workflows et notifications, si nécessaire.

### Frontend
- Dashboard web responsive.
- Interface artisan.
- Interface administrateur.

### Stockage
- Stockage sécurisé des résumés et données nécessaires.
- Conservation des enregistrements audio uniquement si elle est nécessaire et correctement encadrée.

## 6. Projets GitHub à étudier

Ne pas tout reconstruire. Étudier les dépôts et récupérer les composants pertinents après audit.

| Projet | Utilité |
|---|---|
| DeskRoute | Réception téléphonique, calendrier et dashboard |
| OpenFieldService | Gestion des interventions et dispatch |
| Polyglot Booking Agent | Logique de réservation |
| LunarAI Plumbing | Référence fonctionnelle pour les appels de plomberie |

Liens :

- https://github.com/PrabhatMattoo/DeskRoute
- https://github.com/clawnify/OpenFieldService
- https://github.com/abiotov/polyglot-booking-agent
- https://github.com/Abdullah-1121/LunarAI-Plumbing

Attention : vérifier les licences, les dépendances, les versions et la maturité des dépôts avant de reprendre du code. DeskRoute est sous AGPL-3.0, OpenFieldService et Polyglot Booking Agent annoncent MIT. LunarAI Plumbing est présenté comme privé et non redistribuable : ne pas reprendre son code.

Ne pas fusionner les dépôts directement. Les analyser individuellement et extraire uniquement les briques utiles.

## 7. Architecture fonctionnelle

Flux principal :

APPEL ENTRANT
→ Agent vocal IA
→ Qualification de la demande
→ Consultation du calendrier
→ Créneau disponible ?
→ OUI : réservation chez l'artisan initial.
→ NON : recherche d'un partenaire.
→ Partenaire disponible ?
→ OUI : proposition et acceptation de la mission.
→ NON : autre date, prise de message ou rappel.

Le backend doit rester le centre de décision. L'IA vocale ne doit pas décider seule des disponibilités, des paiements ou des commissions.

## 8. Roadmap de développement

### Phase 1 — Audit et choix techniques
- Étudier les dépôts GitHub.
- Comparer Vapi, ElevenLabs et Retell.
- Choisir le backend.
- Définir l'architecture.
- Vérifier les licences.

### Phase 2 — Premier agent téléphonique
- Configurer un numéro.
- Faire fonctionner les appels entrants.
- Adapter les conversations à la plomberie.
- Collecter les informations.
- Générer des résumés.

### Phase 3 — Calendrier
- Connecter Google Calendar.
- Consulter les créneaux.
- Proposer les rendez-vous.
- Enregistrer les réservations.
- Gérer les conflits.

### Phase 4 — Réseau de partenaires
- Créer les profils artisans.
- Enregistrer les zones et spécialités.
- Développer la recherche de disponibilité.
- Ajouter le système d'acceptation des missions.
- Enregistrer les commissions.

### Phase 5 — Dashboard
- Appels.
- Clients.
- Calendrier.
- Interventions.
- Partenaires.
- Notifications.

### Phase 6 — Tests réels
- Tester avec 3 plombiers.
- Observer les appels.
- Mesurer les erreurs.
- Mesurer les coûts.
- Corriger les problèmes.
- Obtenir les premiers clients payants.

## 9. Ce qu'il ne faut PAS développer au départ

Ne pas perdre du temps avec :
- Une marketplace ouverte à toute la France.
- Un système comptable complet.
- Un CRM complexe.
- Une application mobile native.
- Un système sophistiqué d'optimisation des tournées.
- Une IA entraînée de zéro.
- Une facturation et redistribution automatique des commissions.

Le premier objectif est de faire fonctionner parfaitement le parcours téléphonique et la réservation, puis le parcours de secours avec un partenaire.

## 10. Objectif et estimation

Estimation indicative pour un développeur travaillant à temps plein avec Claude Code :

- Démonstration : 3 à 7 jours.
- MVP fonctionnel : 2 à 4 semaines.
- Pilote avec de vrais artisans : 4 à 6 semaines.
- SaaS commercial robuste : 2 à 3 mois ou davantage selon les exigences.

Ces délais dépendent fortement de l'état réel des dépôts réutilisés et du niveau d'expérience technique.

## 11. Vision à long terme

Commencer par les plombiers.

Une fois le modèle validé, étendre progressivement :
- Chauffagistes.
- Électriciens.
- Serruriers.
- Vitriers.
- Autres métiers du dépannage.

L'objectif à long terme est de créer un réseau professionnel où chaque artisan dispose de son secrétaire téléphonique IA et peut recevoir ou transmettre des interventions à des partenaires.

Le produit devient alors plus qu'un standard téléphonique : un système de gestion et de redistribution intelligente des demandes d'intervention.

---

# PRIORITÉ ABSOLUE

Ne pas commencer à coder toutes les fonctionnalités immédiatement.

Commencer par auditer les projets GitHub et choisir les briques techniques à réutiliser. Ensuite, construire un MVP cohérent, avec une architecture propre et évolutive.
