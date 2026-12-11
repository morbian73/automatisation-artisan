# Inviter un partenaire et suivre sa première mission

Cet exercice fonctionne sur le PC avec une base PostgreSQL temporaire, une horloge fixe et des fournisseurs fictifs. L'agenda de Julien est complet. Aucun identifiant personnel, abonnement, appel vocal ou paiement n'est nécessaire.

## Ouvrir l'atelier

1. Dans le terminal du projet, lancer `pnpm db:generer` la première fois après cette mise à jour pour actualiser les tables connues de l'application.
2. Lancer `pnpm demo:partenaire` et attendre le message « Atelier fictif disponible ». Garder ce terminal ouvert.
3. Ouvrir [l'atelier partenaire](http://127.0.0.1:4012/atelier). Si le navigateur refuse la connexion, vérifier que le terminal a terminé le démarrage. La démo statique sur le port 4011 reste indépendante.
4. Utiliser uniquement des exemples fictifs. Les onglets d'un même navigateur partagent la session. Après un changement de compte, rouvrir le tableau et vérifier le nom en haut.

## Faire l'exercice

1. **Julien** — ouvrir son compte, aller dans **Partenaires**, inviter le **06 39 98 00 64** et saisir **12 %**. Revenir à l'atelier.
2. **Camille** — ouvrir le SMS fictif, renseigner l'entreprise et le nom, cocher **Fuite d’eau** et **Chambéry**. Garder les jours et heures proposés. Entrer `camille@demo.invalid` et demander le code. Actualiser les messages de l'atelier sans quitter le formulaire. Reporter le code reçu par e-mail fictif, cocher l'accord sur la commission et créer le compte.
3. **Client** — dans l'atelier, simuler l'appel. Le client fictif consent à la transmission. Ouvrir le SMS de proposition. La fiche masque encore les coordonnées. Accepter la mission. Vérifier la confirmation dans les SMS et le rendez-vous dans le tableau du partenaire.
4. **Après intervention** — ouvrir **Rendez-vous**, déclarer l'intervention réalisée à **200 € HT**. Si le client règle plus tard, enregistrer son règlement sur le rendez-vous. La commission reste prévue jusqu'au règlement. Dans **Commissions**, vérifier **24 € à verser**. Rouvrir le compte de Julien et vérifier **24 € à recevoir**. Le logiciel suit les montants, sans mouvement d'argent.
5. Revenir à l'atelier et utiliser **Fermer et effacer cet exercice** ou arrêter le terminal avec Ctrl+C. Relancer la commande pour repartir de zéro.

## Choix de la version locale

- Un mobile français inconnu reçoit une invitation privée valable 72 heures. L'apporteur peut annuler le lien. Le destinataire peut le refuser sans création de compte. Après expiration ou échec, saisir à nouveau le numéro et le taux. Pour un artisan déjà inscrit, l'invitation reste dans son tableau.
- Le code e-mail est valable 15 minutes avec cinq essais. Le serveur fixe le mobile, le taux et l'apporteur. L'inscription active seulement le lien dans le sens proposé. Elle ne crée aucune ligne téléphonique.
- Une plage commune aux jours sélectionnés, trois communes pilotes et un agenda local. Le premier métier est déduit des prestations. L'artisan choisit s'il reçoit les urgences. L'horloge de l'atelier est figée pour rejouer l'exemple. Les expirations sont testées automatiquement en avançant l'horloge.
- Cette inscription est réservée au développement et aux tests avec fournisseurs fictifs. La boîte locale donne accès aux messages de l'exercice. Ne jamais l'exposer sur Internet. Avant le pilote, prévoir les fournisseurs réels, la vérification des entreprises et du cadre contractuel, la sécurité des liens et la disponibilité de Google Agenda.
