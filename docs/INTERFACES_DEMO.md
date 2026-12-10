# Interfaces et données de démonstration

Ce document prépare le contenu de la démonstration. La mise en page, les couleurs et les essais avec des artisans viendront ensuite. La démo locale contient des exemples fictifs pour les huit onglets du tableau de bord. Le tableau ci-dessous décrit aussi les exemples complémentaires prévus. L’état de réalisation de chaque écran figure dans la [roadmap, phase 4](ROADMAP.md).

| Écran ou interaction | Ce qu’on doit pouvoir y faire | Exemple à préparer |
|---|---|---|
| Entrée de la démo | Explorer le compte d’exemple sans fournir son adresse personnelle. Conserver la connexion par e-mail pour les comptes réels. | Une entrée locale « Essayer avec les données de démonstration » disponible en développement. |
| Premier démarrage | Renseigner l’entreprise, le métier, la zone, les horaires et les types d’intervention. Voir si l’agenda et la ligne sont prêts. | Atelier Démo Alpes, plomberie et chauffage, Chambéry, du lundi au vendredi de 8 h à 17 h. Agenda et ligne simulés. |
| Accueil | Repérer les rappels urgents et la prochaine visite confirmée. | Deux rappels dont un urgent, une visite demain à 10 h. |
| Appels et détail | Retrouver un appel, lire son résumé et, si elle existe, sa transcription. | Une fuite avec message, un entretien avec rendez-vous, un appel interrompu sans transcription. |
| À rappeler | Comprendre le motif, rappeler puis marquer la demande comme traitée. | Camille Démo signale une fuite en cours. Alix Démo demande un devis sans urgence. |
| Rendez-vous | Consulter la liste, la semaine et le détail d’une visite. | Entretien confirmé demain à 10 h chez Lou Démo. Ajouter une visite annulée pour vérifier la distinction. |
| Partenaires | Inviter un artisan, consulter la priorité et les conditions du partenariat. | Atelier Démo Lac, partenaire actif à Annecy, et une seconde invitation en attente. |
| Missions données et reçues | Suivre une proposition et sa réponse, consulter le résultat côté expéditeur et côté destinataire. | Une mission transmise et trois missions reçues : en attente, acceptée avec rendez-vous confirmé, expirée. Seule la mission acceptée affiche les coordonnées fictives. |
| Intervention et commissions | Déclarer une intervention réalisée, lire le montant dû puis enregistrer le paiement reçu. | Une autre mission déjà réalisée, 200 € HT à 10 %, soit 20 € de commission. |
| Paramètres | Modifier le message d’accueil et les préférences de transfert. | Accueil annonçant un assistant virtuel, transfert simulé vers l’artisan. |
| Administration | Consulter les entreprises pilotes, les coûts et les appels en erreur avec un compte administrateur. | Deux ateliers fictifs et un appel en erreur. Identifier explicitement les coûts simulés. |
| Côté appelant et partenaire | Entendre la proposition, recevoir le récapitulatif ou répondre à une mission. | Appel simulé en français, SMS local de confirmation, invitation locale acceptée, refusée ou expirée. |

### Conditions pour une démonstration utilisable

- Utiliser des dates relatives au jour de lancement pour que le prochain rendez-vous reste visible.
- Prévoir une liste vide, une erreur récupérable et une confirmation d’action en plus du parcours habituel.
- Isoler le jeu de démonstration des comptes réels. Permettre de le remettre à zéro après un essai.
- Garder les messages dans la boîte locale. Les essais doivent fonctionner sans compte fournisseur, appel sortant, envoi de SMS ni dépense.

### Essayer la version locale

Depuis le dossier du projet, lancer `node backend/scripts/demo-tableau.ts`, puis ouvrir http://127.0.0.1:4011/demo. Cette commande démarre uniquement la démonstration. Après un redémarrage du serveur habituel, la démo est aussi disponible via le lien sur la page de connexion en développement.

Ouvrir les rappels, traiter celui de Camille et revenir à l’accueil. Le compteur passe de deux à un. Le bouton « Recommencer la démo » restaure les exemples. Les modifications restent dans l’onglet. Dans Partenaires, envoyer l’invitation préremplie ou accepter celle de l’Atelier Démo des Bains. Dans Rendez-vous, déclarer l’intervention passée de Sacha Démo (par exemple 180,50 € HT). Le résultat apparaît sur la fiche. Ce rendez-vous direct ne crée pas de commission.

Dans Rendez-vous, « Voir la semaine » répartit les visites fictives du lundi au dimanche, en heure de Paris. Utiliser « Semaine suivante » pour trouver Charlie Démo. La liste montre aussi une visite annulée chez Noa Démo.

Dans « Premier démarrage », modifier le nom, le métier, la zone, les jours, les horaires et les interventions. L’agenda et la ligne sont simulés. Les réglages restent dans l’onglet et les visites d’exemple gardent leurs créneaux.

Dans « Administration », consulter deux entreprises fictives, leur activité sur 30 jours et un appel en erreur. Cet aperçu permet de vérifier les informations à afficher. Les coûts sont simulés.

Dans « Missions », ouvrir la proposition « Fuite » pour l’accepter ou la refuser. L’acceptation vérifie le créneau dans l’agenda fictif de l’onglet et ajoute la visite dans « Rendez-vous ». Pour essayer le refus après avoir accepté, cliquer sur « Recommencer la démo ». La proposition « Canalisation bouchée » est déjà expirée.

Après l’acceptation de « Fuite », la fiche affiche un aperçu du SMS côté client, avec l’artisan et le créneau confirmés. Aucun message ne quitte l’onglet.

À 375 px, le menu « Aller à » remplace les onglets. Les parcours rappels, vue semaine, déclaration, mission avec SMS, configuration, détail d’appel, invitation, commission, paramètres et administration ont été essayés dans le navigateur sans débordement horizontal.
