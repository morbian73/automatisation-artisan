# Moteur de dispatch — recherche d'un artisan partenaire

> Statut : **Proposé**. Le moteur vit **entièrement dans le backend**. L'agent vocal ne fait que le déclencher (`chercher_partenaire`) et relayer son état.

## 1. Règle fondamentale

> **Aucun rendez-vous n'est confirmé au client sans (1) validation réelle du calendrier du partenaire ET (2) acceptation explicite du partenaire.**

Les deux conditions sont vérifiées **dans la même transaction** au moment de l'acceptation. Si l'une échoue, la mission passe au partenaire suivant.

## 2. Déclenchement

`chercher_partenaire` n'est appelé que si :
1. l'artisan initial n'a aucun créneau compatible avec la demande du client (ou la commune est hors de sa zone mais couverte par un partenaire), **et**
2. le client a **accepté oralement** que sa demande soit transmise à un confrère (consentement enregistré : `consentement_transmission = true`, horodaté), **et**
3. l'artisan initial a activé l'option « transmettre à mes partenaires » (paramètre).

## 3. Filtrage des candidats

L'apporteur saisit le téléphone ou l'e-mail d'une entreprise déjà inscrite dans « Partenaires » et propose son taux. Le partenaire répond depuis son propre tableau. En développement et en test avec fournisseurs fictifs, un mobile français inconnu déclenche une [invitation privée par SMS](ATELIER_PARTENAIRE.md). Le confrère vérifie son adresse électronique, définit son profil et accepte explicitement le taux. Ce lien autorise les transmissions dans un seul sens. Pour transmettre dans l'autre sens, il faut une seconde invitation. Chaque mission nécessite encore son accord.

Avant une nouvelle transmission, le serveur reconsulte les disponibilités de l'entreprise appelée avec les préférences envoyées pour cette recherche. Si un créneau s'est libéré, il le propose au client. Une demande déjà réservée ne déclenche aucune mission. En cas de demandes simultanées, le verrou sur la demande empêche de réserver en direct et de lancer une mission en parallèle.

Candidats = artisans ayant un **partenariat actif** avec l'artisan initial (réseau fermé, accepté des deux côtés).

| # | Critère | Règle |
|---|---|---|
| F1 | Statut | Compte actif, profil complet, agenda connecté, `accepte_missions = true`. |
| F2 | Métier / spécialité | La catégorie de la demande ∈ spécialités du partenaire. |
| F3 | Zone | La commune (code INSEE) ∈ zone du partenaire, **ou** distance ≤ rayon déclaré (géocodage BAN). |
| F4 | Conditions | Respect des conditions déclarées : urgences acceptées ?, week-end ?, type de logement, montant minimal, types de chauffe-eau, etc. |
| F5 | Disponibilité | Au moins un créneau libre dans la fenêtre souhaitée par le client (même calcul que pour l'artisan initial : horaires − Google − tampons). |
| F6 | Fréquence | Pas déjà sollicité pour **cette** mission ; pas plus de N sollicitations en attente simultanées (anti-spam, N = 2 par défaut). |
| F7 | Blocage | Pas de blocage explicite par l'artisan initial ou par le client. |

Lorsque plusieurs clients demandent un partenaire en même temps, le serveur recompte les propositions en attente avant chaque nouvelle sollicitation. La limite vaut pour l’entreprise partenaire, y compris si plusieurs apporteurs la sollicitent. Si le premier partenaire a atteint sa limite, le serveur essaie le suivant dans le classement.

## 4. Ordre de sollicitation

Score décroissant (pondérations paramétrables en admin) :
1. **Priorité déclarée** par l'artisan initial (partenaire favori = rang 1).
2. **Créneau le plus proche** de la préférence du client (urgence ⇒ poids fort).
3. **Distance** (plus proche d'abord).
4. **Fiabilité** : taux d'acceptation et taux de missions réalisées sur 90 jours.
5. **Équité** : léger bonus au partenaire le moins sollicité récemment.

Sollicitation **séquentielle** (un partenaire à la fois), pour éviter que deux partenaires acceptent la même mission. Option future : parallèle limitée avec « premier qui accepte ».

## 5. Délais

| Situation | Délai de réponse du partenaire | Nombre max de partenaires sollicités |
|---|---|---|
| Urgence | **5 min** | 3 |
| Standard (créneau ≤ 48 h) | **15 min** | 4 |
| Standard (créneau > 48 h) | **60 min** | 4 |
| Nuit (21 h → 7 h), hors urgence | La sollicitation part à 7 h | — |

Délai global maximum : si aucune acceptation au bout de **2 h** (standard) ou **20 min** (urgence), la mission passe en `echec` et la demande revient à l'artisan initial (« à rappeler »).

## 6. Cycle de vie d'une mission

```mermaid
stateDiagram-v2
    [*] --> Recherche : chercher_partenaire
    Recherche --> Proposee : candidat trouvé → SMS au partenaire
    Recherche --> Echec : aucun candidat
    Proposee --> Verification : partenaire clique « Accepter »
    Proposee --> Recherche : refus / délai dépassé
    Verification --> Acceptee : créneau encore libre (verrou + Google) 
    Verification --> Recherche : créneau pris entre-temps
    Acceptee --> Realisee : partenaire marque « réalisée »
    Acceptee --> Annulee : client ou partenaire annule
    Realisee --> [*]
    Echec --> [*]
    Annulee --> [*]
```

À l'état **Acceptee** :
- événement créé dans l'agenda du partenaire ;
- SMS de confirmation au client, avec le nom de l'entreprise partenaire, la date, la plage et un lien d'annulation ;
- notification à l'artisan initial ;
- **commission** créée avec le statut `prevue` (taux issu du partenariat). Elle passe à `due` quand la mission est marquée `realisee` et payée (déclaration du partenaire), puis à `payee` par saisie manuelle. **Aucun paiement automatique au MVP.**

## 7. Sollicitation du partenaire

SMS (et e-mail) :
> « [NomPlateforme] Mission proposée par {entreprise_initiale} : fuite sous évier, Chambéry (73000), mardi 12/11 14 h–16 h. Commission convenue : 10 %. Répondez avant 14 h 35 : {lien} »

Avant acceptation, la page présente les informations structurées de la proposition, dont la catégorie, la commune et le créneau. Elle masque aussi la description libre, qui pourrait contenir des coordonnées. Les coordonnées complètes ne sont révélées **qu'après acceptation** et validation du créneau.

## 8. Ce que dit l'agent pendant l'attente

L'appel ne peut pas raisonnablement durer 15 min. Comportement :

1. Lancement : « {prenom_artisan} est complet sur cette période. Je transmets votre demande à un confrère de confiance de son réseau, dans votre secteur. »
2. **Jamais** de « c'est confirmé » à ce stade.
3. Si une acceptation arrive pendant l'appel (urgence, partenaire réactif, < 60 s) : l'outil `etat_mission` peut renvoyer `acceptee`, et l'agent peut alors confirmer. Une seule vérification, après une courte attente (« un instant, je vérifie… »).
4. Sinon : « Vous recevrez un **SMS de confirmation** dès qu'un artisan aura accepté, normalement dans les {délai} prochaines minutes. Si personne n'est disponible, {prenom_artisan} vous rappellera. Est-ce que ça vous va ? »
5. En cas d'échec final : SMS au client « Aucun artisan n'est disponible sur ce créneau, {entreprise_initiale} vous recontacte » + demande « à rappeler » chez l'artisan initial.

## 9. Garde-fous

- **Verrou** par mission (`SELECT … FOR UPDATE`) : une seule acceptation possible.
- **Verrou** par créneau du partenaire, partagé avec ses propres appels entrants (même service calendrier).
- Liens à usage unique, valables jusqu'à l'expiration du délai de réponse.
- Toute transition est journalisée (`mission_evenements`) pour l'audit et les litiges de commission.
- Tâches différées (expiration des délais) gérées par **pg-boss**, avec reprise après redémarrage.

## 10. Paramètres (valeurs par défaut)

| Paramètre | Défaut |
|---|---|
| `dispatch.delai_reponse_urgence_min` | 5 |
| `dispatch.delai_reponse_standard_min` | 15 |
| `dispatch.delai_reponse_lointain_min` | 60 |
| `dispatch.max_partenaires_urgence` | 3 |
| `dispatch.max_partenaires_standard` | 4 |
| `dispatch.delai_global_standard_min` | 120 |
| `dispatch.plage_silence` | 21:00–07:00 |
| `dispatch.max_sollicitations_simultanees` | 2 |
