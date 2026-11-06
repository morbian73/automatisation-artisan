# PRD — Secrétaire téléphonique IA pour artisans (MVP)

> Statut : **Brouillon Phase 0** — à valider. Source fonctionnelle : [CAHIER_DES_CHARGES.md](CAHIER_DES_CHARGES.md).
> Dernière mise à jour : 2026-11-06.

## 1. Problème et proposition de valeur

Un artisan sur un chantier ne peut pas décrocher. Chaque appel manqué est un client qui appelle le concurrent suivant. Quand il est complet, il refuse des interventions qu'un confrère aurait pu prendre.

**Promesse :** « Ne perdez plus aucun client parce que vous ne pouvez pas répondre au téléphone ou parce que votre planning est complet. »

## 2. Périmètre métiers

- Le produit vise **les artisans du dépannage et du bâtiment**. Le modèle est générique (métiers, catégories d'intervention et spécialités sont des données, pas du code). Voir [ADR 0011](decisions/0011-perimetre-metiers.md).
- **Pilote : plomberie + chauffage** (métiers très proches : chauffe-eau, chaudière, fuites, radiateurs).
- Métiers suivants (simples paramétrages) : électricité, serrurerie, vitrerie, autres.
- **Zone pilote : Aix-les-Bains, Chambéry, Annecy** (Savoie 73 / Haute-Savoie 74).

## 3. Personas

| Persona | Profil | Besoin principal | Ce qui le ferait partir |
|---|---|---|---|
| **Marc, artisan solo** | Plombier-chauffagiste à Chambéry, 45 ans, seul, sur chantier 8 h/jour, gère son agenda sur Google Agenda depuis son téléphone. | Ne rater aucun appel, retrouver un résumé clair, des RDV posés sans double réservation. | Un RDV mal posé, une IA qui dit n'importe quoi au client, une appli compliquée. |
| **Sophie, gérante d'une petite entreprise** | SARL de 3 à 6 personnes à Annecy (plomberie + chauffage), gère plusieurs agendas. | Répartir les appels entre ses techniciens, suivre les demandes en attente, voir ce qui part chez les partenaires. | Manque de visibilité, coût qui grimpe avec le nombre d'appels. |
| **Karim, artisan partenaire** | Chauffagiste à Aix-les-Bains, membre du réseau, reçoit des missions d'autres artisans. | Recevoir une mission claire par SMS, accepter/refuser en un clic, savoir quelle commission il devra. | Sollicitations trop fréquentes, missions hors zone, conditions floues. |
| **Mme Durand, cliente finale** | Particulière avec une fuite sous l'évier un samedi matin. | Être rassurée vite, avoir un créneau confirmé, recevoir un SMS. | Attendre, répéter son problème, une fausse confirmation. |
| **Admin plateforme** (nous) | Opère le SaaS pendant le pilote. | Voir les appels en erreur, les coûts, intervenir manuellement. | Absence de journaux, impossibilité de corriger une donnée. |

## 4. Parcours utilisateurs

### P1 — Appel entrant, créneau disponible chez l'artisan (cas nominal)
1. Mme Durand appelle le numéro de Marc ; Marc ne décroche pas (renvoi conditionnel) ou le numéro est directement celui de l'assistant.
2. L'assistant se présente **comme assistant virtuel de l'entreprise de Marc** et annonce que l'appel peut être transcrit.
3. Il qualifie : catégorie (fuite), urgence (non bloquante), adresse (dans la zone), nom, téléphone.
4. Il appelle l'outil `verifier_disponibilite` → le backend renvoie 2 ou 3 créneaux réels.
5. Mme Durand choisit ; l'assistant appelle `reserver_creneau` ; le backend vérifie à nouveau, crée l'événement Google Agenda et répond « confirmé ».
6. L'assistant confirme oralement ; SMS de confirmation à la cliente ; notification + résumé à Marc.

### P2 — Artisan complet → partenaire
1. Étapes 1 à 4 de P1, aucun créneau compatible.
2. L'assistant propose : « Je peux chercher un confrère de confiance disponible plus tôt. » Si la cliente accepte (consentement au transfert de ses coordonnées), outil `chercher_partenaire`.
3. Le backend sollicite les partenaires l'un après l'autre (voir [MOTEUR_DISPATCH.md](MOTEUR_DISPATCH.md)).
4. Si un partenaire accepte **et** que son créneau est validé : SMS de confirmation à la cliente avec le nom du partenaire, notification à Marc, mission + commission enregistrées.
5. Sinon : autre date chez Marc, prise de message ou rappel programmé.

> Le délai d'acceptation d'un partenaire (minutes) dépasse la durée raisonnable d'un appel. La cliente raccroche donc souvent **avant** la confirmation : l'assistant annonce clairement « vous recevrez un SMS de confirmation dès qu'un artisan a accepté » et ne promet rien.

### P3 — Urgence
1. Mots-clés ou réponses indiquant un dégât des eaux en cours, plus d'eau du tout, fuite de gaz, plus de chauffage en hiver avec personne vulnérable…
2. Consignes de sécurité immédiates (couper l'arrivée d'eau, ne pas toucher l'électricité, **gaz : quitter les lieux et appeler le 0 800 47 33 33 / 112**).
3. Tentative de transfert vers l'artisan (`transferer_artisan`) ; si échec : alerte SMS urgente à l'artisan + recherche partenaire en priorité.

### P4 — Prise de message
Hors sujet, demande de devis complexe, client qui refuse l'IA, ou toute situation non gérée → `prendre_message` : résumé + rappel demandé, notification à l'artisan.

### P5 — Artisan : configuration et suivi
Inscription → connexion Google Agenda → horaires de travail → zone (communes / codes postaux / rayon) → catégories et durées → paramètres de l'assistant (nom de l'entreprise, ton, numéro de transfert) → partenaires de confiance → tableau de bord.

### P6 — Partenaire : réception de mission
SMS avec lien sécurisé à usage unique → fiche mission (catégorie, commune, créneau, **sans l'adresse exacte ni le téléphone avant acceptation**) → Accepter / Refuser → si accepté : coordonnées complètes + événement dans son agenda.

## 5. User stories et critères d'acceptation

Priorité : **M** = indispensable au MVP, **S** = souhaitable au pilote, **C** = plus tard.

### A. Agent téléphonique
| ID | Story | Prio | Critères d'acceptation |
|---|---|---|---|
| A1 | En tant que client, je suis accueilli en français naturel en moins de 2 s. | M | Décroché < 3 sonneries ; premier message < 2 s ; annonce IA + transcription dans la 1ʳᵉ phrase. |
| A2 | En tant qu'artisan, je veux que la demande soit classée dans une catégorie de mon métier. | M | Catégorie ∈ référentiel du métier ou « autre » ; testé sur les 20 appels-tests avec ≥ 90 % de bonne catégorie. |
| A3 | En tant qu'artisan, je veux que les urgences soient repérées. | M | Les 6 scénarios d'urgence de [TESTS.md](TESTS.md) sont marqués `urgence=true` ; consignes de sécurité dites pour gaz et dégât des eaux. |
| A4 | En tant qu'artisan, je veux nom, téléphone, adresse et description fiables. | M | Téléphone au format E.164 validé ; adresse géocodée (commune + CP) ; reformulation et confirmation orale de l'adresse et du téléphone. |
| A5 | En tant qu'artisan, je reçois un résumé structuré après chaque appel. | M | Résumé < 1 min après raccroché, avec catégorie, urgence, coordonnées, issue (RDV / message / partenaire / échec). |
| A6 | En tant que client urgent, je suis transféré à l'artisan si possible. | S | Transfert tenté si urgence ou demande explicite ; en cas d'échec, message + alerte SMS. |
| A7 | En tant que client, je peux refuser de parler à une IA. | M | Phrase-clé « je veux parler à quelqu'un » → transfert ou prise de message, jamais d'insistance. |

### B. Calendrier
| ID | Story | Prio | Critères |
|---|---|---|---|
| B1 | Connecter mon Google Agenda (OAuth). | M | Jeton stocké chiffré ; révocation possible ; choix de l'agenda cible. |
| B2 | Définir mes horaires et jours de travail, pauses, congés. | M | Aucun créneau proposé hors horaires (test automatisé). |
| B3 | Durée d'intervention selon la catégorie + temps de trajet tampon. | M | Durée et tampon paramétrables ; le créneau proposé respecte durée + tampon. |
| B4 | Aucune double réservation. | M | Revérification de la disponibilité au moment de `reserver_creneau` + verrou en base ; test de concurrence (2 appels simultanés sur le même créneau → 1 seul succès). |
| B5 | Les RDV créés apparaissent dans mon agenda avec le résumé. | M | Événement créé avec titre normalisé, adresse, téléphone, lien vers la fiche. |

### C. Réseau de partenaires
| ID | Story | Prio | Critères |
|---|---|---|---|
| C1 | Créer mon profil artisan (métiers, spécialités, zone, conditions). | M | Profil complet requis avant d'être sollicitable. |
| C2 | Choisir mes partenaires de confiance (réseau **fermé**, sur invitation). | M | Seuls les partenariats acceptés des deux côtés sont utilisés par le dispatch. |
| C3 | Être sollicité pour une mission et accepter/refuser. | M | Lien expirant ; délai de réponse paramétrable ; refus/absence → suivant. |
| C4 | Voir l'historique des missions données et reçues. | M | Liste filtrable ; statut à jour. |
| C5 | Suivre les commissions dues/à percevoir. | M | Commission calculée à partir du taux du partenariat ; statut : prévue → due → payée (saisie **manuelle**). |

### D. Tableau de bord
| ID | Story | Prio | Critères |
|---|---|---|---|
| D1 | Voir mes appels et leurs résumés. | M | Liste paginée, filtre par issue/urgence. |
| D2 | Voir mes RDV et demandes en attente. | M | Demandes en attente = messages + rappels non traités. |
| D3 | Voir missions transmises et commissions. | M | Totaux du mois. |
| D4 | Régler mon assistant, mes horaires et zones. | M | Modifications prises en compte au prochain appel. |
| D5 | Admin : voir tous les appels, erreurs et coûts. | S | Coût par appel affiché lorsque le fournisseur le renvoie. |

### E. Notifications
| ID | Story | Prio | Critères |
|---|---|---|---|
| E1 | SMS de confirmation au client. | M | Envoyé uniquement après confirmation backend ; contient date, heure, artisan, lien d'annulation/rappel. |
| E2 | Notification à l'artisan (SMS + e-mail). | M | Pour chaque RDV, message, urgence. |
| E3 | Notification au partenaire. | M | Voir C3. |
| E4 | Alerte urgente. | M | SMS immédiat + tentative d'appel/transfert. |
| E5 | Rappel de RDV au client la veille. | S | Envoyé à 18 h la veille, désactivable. |

## 6. Hors périmètre du MVP (section 9 du cahier des charges)

Ne **pas** développer au départ :
- Une marketplace ouverte à toute la France (le réseau est **fermé, sur invitation**, limité à la zone pilote).
- Un système comptable complet.
- Un CRM complexe (fiche client minimale uniquement).
- Une application mobile native (dashboard web responsive uniquement).
- Un système sophistiqué d'optimisation des tournées (tampon de trajet fixe uniquement).
- Une IA entraînée de zéro (fournisseur vocal + LLM du marché).
- Une facturation et redistribution automatique des commissions (suivi + saisie manuelle uniquement).

Également exclus du MVP : paiement en ligne des interventions, devis chiffrés automatiques, multilingue, appels sortants de prospection.

## 7. Indicateurs de succès du pilote

Voir [TESTS.md](TESTS.md) §5. Cibles indicatives : ≥ 70 % des appels qualifiés aboutissent à un RDV ou une mission ; 0 double réservation ; 0 fausse confirmation ; coût moyen < 0,60 € par appel ; ≥ 2 artisans sur 3 prêts à payer à la fin du pilote.
