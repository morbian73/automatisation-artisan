# Flux d'appel et script conversationnel de l'agent

> Statut : **Proposé**. Ce document sert de base au prompt de l'agent (dossier `voice-agent/`).
> Rappel : l'agent **n'invente aucun créneau, aucune confirmation, aucun prix**. Tout passe par les outils décrits dans [API.md](API.md).

## 1. Structure

- **Tronc commun** (tous métiers) : accueil → identification de la demande → urgence → collecte → zone → créneau → confirmation → clôture.
- **Modules de qualification par métier** : questions spécifiques et règles d'urgence. Ils sont fournis par le backend (`debut_appel` renvoie le métier et ses catégories), et le prompt n'est pas modifié.
- Module détaillé pour le pilote : **plomberie / chauffage** (§4). Électricité et serrurerie sont esquissées (§5).

## 2. Diagramme d'états

```mermaid
stateDiagram-v2
    [*] --> Accueil
    Accueil --> Identification : client parle
    Accueil --> PriseMessage : refuse l'IA / demande un humain (transfert impossible)
    Accueil --> Transfert : demande un humain (transfert possible)

    Identification --> Urgence : signaux d'urgence
    Identification --> Qualification : demande standard
    Identification --> HorsSujet : non lié au métier
    Identification --> FauxAppel : silence / canular / démarchage

    Urgence --> ConsignesSecurite
    ConsignesSecurite --> Transfert : artisan joignable
    ConsignesSecurite --> Collecte : transfert échoué → collecte rapide

    Qualification --> Collecte
    Collecte --> VerifZone
    VerifZone --> RechercheCreneau : dans la zone
    VerifZone --> HorsZone : hors zone

    RechercheCreneau --> PropositionCreneau : créneaux trouvés
    RechercheCreneau --> OffrePartenaire : aucun créneau acceptable
    PropositionCreneau --> Reservation : client choisit
    PropositionCreneau --> OffrePartenaire : aucun ne convient
    Reservation --> Confirmation : status = confirme
    Reservation --> RechercheCreneau : créneau pris entre-temps
    Reservation --> PriseMessage : erreur backend

    OffrePartenaire --> DispatchLance : client accepte
    OffrePartenaire --> AutreDate : client refuse
    DispatchLance --> Cloture : « SMS dès acceptation »
    AutreDate --> PropositionCreneau
    AutreDate --> PriseMessage

    HorsZone --> OffrePartenaire : partenaire couvrant la zone possible
    HorsZone --> Cloture : aucun
    HorsSujet --> Cloture
    FauxAppel --> Cloture
    Transfert --> [*] : transfert réussi
    Transfert --> PriseMessage : échec
    PriseMessage --> Cloture
    Confirmation --> Cloture
    Cloture --> [*]
```

Tout état peut passer à **Cloture** si le client raccroche (§6). Le résumé est alors produit avec `issue = abandon`.

## 3. Script du tronc commun

Les formulations sont des **exemples** : l'agent reste naturel, avec des phrases courtes et le vouvoiement.

### 3.1 Accueil
> « Bonjour, vous êtes bien chez **{nom_entreprise}**. Je suis l'assistant virtuel de {prenom_artisan}, qui est actuellement sur un chantier. Cet appel est transcrit pour transmettre votre demande. Comment puis-je vous aider ? »

- L'annonce de l'IA et de la transcription est **obligatoire** dans la première réplique (voir [RGPD_ET_JURIDIQUE.md](RGPD_ET_JURIDIQUE.md)).
- Si un enregistrement audio est conservé (option, ADR 0010), le dire explicitement.

### 3.2 Identification de la demande
- Laisser le client expliquer **sans l'interrompre**, puis reformuler : « Si je comprends bien, vous avez une fuite sous l'évier de la cuisine, c'est bien ça ? »
- Outil `qualifier_demande` → catégorie + urgence + questions manquantes.

### 3.3 Collecte des informations (dans cet ordre)
1. **Nom** : « À quel nom dois-je noter la demande ? »
2. **Téléphone** : par défaut, le numéro appelant. « Je vous rappelle au numéro avec lequel vous appelez, le 06 12… ? » Si numéro masqué : le demander et le **relire chiffre par chiffre**.
3. **Adresse** : numéro, rue, commune. **Relire l'adresse**. Outil `verifier_zone`.
4. **Précisions** du module métier (§4).
5. **Disponibilités** du client : « Vous êtes plutôt disponible quand ? En semaine, le matin, l'après-midi ? »

### 3.4 Proposition de créneau
- Outil `verifier_disponibilite` → au plus 3 créneaux.
- « {prenom_artisan} peut passer **mardi 12 novembre entre 14 h et 16 h**, ou **mercredi matin entre 8 h et 10 h**. Qu'est-ce qui vous convient le mieux ? »
- On parle de **plages d'arrivée**, pas d'heure exacte (temps de trajet).

### 3.5 Réservation et confirmation
- Outil `reserver_creneau(jeton)`.
- Avec `etat = "confirme"`, reprends le `message_agent` avec la date complète et l’adresse. Annonce le SMS de confirmation uniquement si `donnees.sms_envoye = true`. En cas de panne SMS, le rendez-vous confirmé reste réservé.
- Si `etat = "indisponible"` : « Ce créneau vient d'être pris, je regarde les autres disponibilités. » → retour à 3.4.

### 3.6 Clôture
> « Y a-t-il autre chose ? … Merci, bonne journée. »
Le backend reçoit le webhook de fin d'appel, puis génère le résumé et les notifications.

## 4. Module plomberie / chauffage (pilote)

| Catégorie (`code`) | Questions de qualification | Durée par défaut | Urgence si… |
|---|---|---|---|
| `fuite` | Où (sous évier, WC, plafond, compteur) ? L'eau coule-t-elle en continu ? Avez-vous pu couper l'arrivée d'eau ? | 1 h 30 | Fuite active non maîtrisée, eau qui coule chez un voisin ou au plafond. |
| `canalisation_bouchee` | Quel équipement (évier, WC, douche, toutes les évacuations) ? Débordement ? | 1 h 30 | WC unique bouché + débordement, refoulement d'eaux usées. |
| `chauffe_eau` | Type (électrique, gaz, thermodynamique), marque/âge si connu, symptôme (plus d'eau chaude, fuite, disjoncte) ? | 2 h | Plus d'eau chaude **et** personne vulnérable, ou fuite du ballon. |
| `chauffage_chaudiere` | Type (gaz, fioul, granulés, PAC), message d'erreur, radiateurs froids ? | 2 h | Plus de chauffage entre novembre et mars avec personne vulnérable ; **odeur de gaz**. |
| `installation` | Quoi (sanitaire, cuisine, salle de bain, chauffe-eau neuf) ? Matériel déjà acheté ? | 1 h (visite) | Jamais. |
| `devis` | Nature des travaux, délai souhaité. | 1 h (visite) | Jamais → souvent **prise de message**. |
| `depannage_autre` | Description libre. | 1 h 30 | Selon les signaux généraux. |

**Signaux d'urgence généraux :** « ça inonde », « ça coule chez le voisin », « dégât des eaux », « plus d'eau du tout », « odeur de gaz », « ça sent le gaz », « eau près du tableau électrique », « personne âgée / bébé sans chauffage ».

**Consignes de sécurité (dites avant toute chose) :**
- Dégât des eaux : « Si vous le pouvez, coupez l'arrivée d'eau générale, souvent près du compteur. Évitez de toucher aux prises ou appareils électriques mouillés. »
- **Odeur de gaz** : « Ne touchez à aucun interrupteur, n'allumez rien, ouvrez les fenêtres, sortez du logement et appelez **Urgence Sécurité Gaz au 0 800 47 33 33** ou le **112**. » → l'agent **ne prend pas de RDV**. Il alerte l'artisan et clôt l'appel.

## 5. Autres métiers (esquisse, hors pilote)

| Métier | Catégories types | Urgences typiques |
|---|---|---|
| Électricité | panne générale, disjoncteur qui saute, prise/éclairage, tableau, installation | odeur de brûlé, étincelles, fil dénudé, panne totale avec équipement médical |
| Serrurerie | porte claquée, clé perdue/cassée, serrure forcée, changement de serrure | personne enfermée dehors avec enfant, effraction récente |
| Vitrerie | vitre cassée, double vitrage, vitrine | vitrage brisé après effraction, risque de coupure |

## 6. Cas limites

| Cas | Comportement attendu |
|---|---|
| **Client qui raccroche** en cours d'appel | Le webhook de fin arrive avec `issue = abandon`. Si le nom et le téléphone ont été recueillis : demande en attente + notification à l'artisan (« appel interrompu, à rappeler »). Aucun RDV n'est créé si la réservation n'était pas confirmée. |
| Raccroche **pendant** `reserver_creneau` | Le backend termine la réservation (idempotente) ; si `confirme`, le SMS de confirmation sert de preuve. |
| **Adresse hors zone** | « {prenom_artisan} n'intervient pas à {commune}. » → proposition de partenaire couvrant la commune si le réseau en a un, sinon fin polie. Jamais de RDV hors zone. |
| Adresse incomplète ou introuvable | Redemander une fois la commune et le code postal ; sinon prise de message avec la mention « adresse à confirmer ». |
| **Client agressif / insultant** | Rester calme, une reformulation empathique. Si les insultes persistent : « Je vais transmettre votre message à {prenom_artisan}. » → prise de message puis clôture. Pas de transfert automatique. |
| **Appel non lié au métier** | « Nous sommes une entreprise de {métier}, je ne peux pas vous aider pour cela. » Clôture. `issue = hors_sujet`. |
| **Démarchage commercial** | « Je note votre message. » Prise de message minimale, marquée `demarchage`, sans notification urgente. |
| **Faux appel / canular / silence** | Silence de 10 s → « Je ne vous entends pas. » Encore 10 s → clôture. Canular manifeste : clôture polie. `issue = faux_appel`. Pas de SMS. |
| Client qui demande **un prix** | « Je ne peux pas vous donner de tarif, {prenom_artisan} vous le précisera lors de son passage ou par devis. » |
| Client qui veut **annuler / déplacer** un RDV | Outil `chercher_rdv_client` (via le numéro appelant), puis `annuler_rdv` ou nouvelle réservation. Sur `trop_tard`, le rendez-vous reste prévu et le backend enregistre la demande d’annulation dans les rappels. L’artisan reçoit le message à la fin de l’appel. Si la demande est ambiguë, prendre un message. |
| Client déjà connu | `debut_appel` renvoie le prénom et le dernier RDV ; l'agent peut dire « Bonjour Madame Durand ». |
| Client qui refuse l'IA | Transfert si possible, sinon prise de message. Jamais d'insistance. |
| Client ne parlant pas français | Une tentative courte en anglais si le fournisseur le permet, sinon prise de message (numéro uniquement). Hors périmètre MVP. |
| Outil en erreur / délai dépassé (> 5 s) | « Je n'arrive pas à consulter l'agenda pour l'instant. Je transmets votre demande, {prenom_artisan} vous rappelle rapidement. » → `prendre_message`. |
| Client confus sur le créneau | Reformuler la date complète (« mardi 12 novembre ») ; jamais « demain » seul. |

## 7. Transfert vers l'artisan

- Déclencheurs : urgence, demande explicite d'un humain, client existant avec un chantier en cours.
- Outil `transferer_artisan` → le backend renvoie le numéro et les horaires de transfert autorisés.
- Annonce : « Je vous mets en relation avec {prenom_artisan}, ne quittez pas. »
- Transfert « tiède » si le fournisseur le permet (résumé chuchoté à l'artisan), sinon transfert simple.
- Échec ou absence de réponse en 20 s : retour vers l'agent → prise de message + SMS urgent à l'artisan.
- **Anti-boucle** : l'artisan a programmé un renvoi de son mobile vers l'assistant. Si le transfert aboutit sur ce renvoi, l'appel reviendrait à l'agent. Le backend détecte un appel entrant dont l'appelant est le numéro de l'assistant lui-même (ou un transfert en cours pour le même `call_id`) et bascule directement en prise de message. Voir [ADR 0003](decisions/0003-telephonie.md).

## 8. Prise de message

Champs : nom, téléphone, commune, catégorie, urgence, message libre, meilleur moment pour rappeler.
> « Je transmets votre message à {prenom_artisan}, qui vous rappellera {délai indicatif renvoyé par le backend}. »
