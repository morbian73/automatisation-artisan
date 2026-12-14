# Journal du mode autonome

> Ce journal est tenu par Claude Code pendant le travail en autonomie demandé par le fondateur le 2026-11-10 (travail réalisé du 10 au 13 novembre 2026).
> Il contient : les décisions prises seul, ce qui tourne avec de faux fournisseurs, ce que le fondateur devra faire lui-même, et les problèmes connus.

## 1. Règles du mode autonome (rappel)
- Tâches de la ROADMAP dans l'ordre ; pour chacune : plan court, code, tests, `pnpm verifier`, commit, fusion dans `main`, coche.
- Aucun compte créé, aucune vraie clé, aucune dépense.
- Quand une tâche demande une action du fondateur : alternative locale (base embarquée, faux fournisseurs), puis on continue.
- On ne contourne jamais les tests.

État à la fin : `pnpm verifier` au vert (201 tests), `pnpm test:appels` au vert (26 scénarios sur 26), tout est fusionné dans `main`.

## 2. Décisions prises seul (à relire)

Les plus importantes d'abord.

| # | Tâche | Décision | Pourquoi |
|---|---|---|---|
| 1 | 1.02 | Base de développement et de tests : **PostgreSQL embarqué** (paquet `embedded-postgres`) au lieu de Docker. [ADR 0013](decisions/0013-base-locale-embarquee.md). Version embarquée : PostgreSQL 18 (production prévue : 16). | Docker n'est pas installé ; il fallait un vrai PostgreSQL sans rien te demander. |
| 2 | 4.01 | **Connexion par lien magique écrite « à la main »** (environ 150 lignes) au lieu de la bibliothèque Better Auth, et **tableau de bord provisoire** servi par le backend (`/app`) au lieu de Next.js. [ADR 0014](decisions/0014-connexion-et-tableau-de-bord-provisoires.md). | Aller au bout du parcours sans installer un second gros projet sur un poste très lent. L'API est prête pour le vrai dashboard. |
| 3 | 1.07 | **Qualification des demandes par mots-clés** dans le backend (catégorie, urgence, gaz, démarchage, hors sujet), sans IA. Fichier : `backend/src/agent/qualification.ts`. | Aucune clé d'API ; déterministe, donc testable. Limite : une formulation inhabituelle peut être mal classée (voir §6). |
| 4 | 1.08 | **Résumé d'appel construit par le backend** à partir de ce qu'il sait (demande, client, RDV, outils appelés), sans LLM. | Rien d'inventé dans le résumé ; pas de clé d'API. |
| 5 | 2.06 | La contrainte anti double réservation porte sur l'expression `tstzrange(debut, fin)` et non sur une colonne `plage`. | Prisma ne sait pas gérer une colonne de type « plage » ; même protection, schéma plus simple. |
| 6 | 3.06 | La **page de mission du partenaire** (`/m/{jeton}`) est servie par le backend (HTML simple). Le lien du SMS pointe vers `API_URL`. | Fonctionne sans le dashboard ; un seul service à déployer. |
| 7 | 3.02 | On ne peut inviter comme partenaire qu'une entreprise **déjà inscrite** (recherche par e-mail ou téléphone). | L'inscription en libre-service (4.02) n'existe pas encore. |
| 8 | 3.02 | Changer le **taux de commission** remet le partenariat à « invité » jusqu'à l'accord du partenaire. Taux plafonné à 50 %. | « Accord des deux parties requis pour le taux » (API.md) ; le plafond évite une faute de frappe. |
| 9 | 3.05 | Jeton du lien de mission = identifiant de la sollicitation + signature (HMAC). La base ne stocke que son empreinte. | Permet d'envoyer le SMS en différé (plage de silence 21 h–7 h) sans stocker le jeton. |
| 10 | 2.10 / 3.07 | Les tâches différées sont des fonctions « rejouables » qui regardent l'état de la base (`traiterEcheances`), déclenchées chaque minute par **pg-boss**. | Testable avec une horloge simulée ; rien n'est perdu après un redémarrage. |
| 11 | 1.12 | Banc d'appels : l'agent est un **script** (il appelle les outils dans l'ordre du scénario), pas un client simulé par un LLM. | Pas de clé d'API. Le banc vérifie tout ce que le backend garantit, pas la conversation. |
| 12 | 1.12 | Nouvelle issue d'appel **`hors_zone`** (absente du modèle de données initial) : demande clôturée, e-mail à l'artisan mais pas de SMS. | Un client hors zone n'est ni un « abandon » ni un « hors sujet ». |
| 13 | 1.07 | Nouveaux états d'outils, en plus de ceux d'API.md : `demarchage`, `boucle_transfert`, `telephone_manquant`, `telephone_invalide`, `adresse_manquante`, `categorie_manquante`, `rdv_non_autorise`, `deja_reserve`, `arguments_invalides`. | Cas rencontrés en écrivant les outils ; chacun a un message prêt pour l'agent. |
| 14 | 2.05 | `verifier_disponibilite` **refuse de proposer des créneaux tant que l'adresse n'a pas été vérifiée** dans la zone. Jeton de créneau valable 15 minutes. | Garantit « aucun RDV hors zone », même si l'agent se trompe d'ordre. |
| 15 | 2.09 | Annulation impossible par l'assistant à moins de 2 h du rendez-vous (prise de message à la place). Déplacement = nouveau RDV confirmé, puis annulation de l'ancien. | Valeur d'API.md ; on ne perd jamais l'ancien créneau avant d'avoir le nouveau. |
| 16 | 1.09 | SMS au client seulement si son numéro est un mobile français (06/07). | Un fixe ne reçoit pas de SMS. |
| 17 | 1.06 | Un message d'accueil personnalisé ne peut pas supprimer l'annonce « assistant virtuel / appel transcrit » : le backend la rajoute. | Obligation RGPD (règle 8). |
| 18 | 5.05 | Purges : à 90 jours, on efface transcription, description libre, arguments des outils et contenu des SMS ; à 30 jours, faux appels et démarchage. Chaque nuit à 3 h. | Durées de RGPD_ET_JURIDIQUE.md §3.2. |
| 19 | 1.02 | Prisma 7 (la 8 n'est qu'en préversion). Colonnes en français dans le code (`raison_sociale`). Migrations : 5 fichiers regroupés par phase plutôt qu'un par tâche. | Une seule nomenclature à apprendre ; moins de lenteur sur ce poste. |
| 20 | 1.02 | Scripts d'installation autorisés pour 3 paquets (`prisma`, `@prisma/engines`, `@embedded-postgres/windows-x64`) dans `pnpm-workspace.yaml`. | pnpm les bloque par défaut ; ils sont nécessaires. |
| 21 | 1.02 | Commande `pnpm initialiser` : crée `.env` avec des secrets aléatoires (jamais affichés, jamais versionnés). | Tu n'as aucune valeur à inventer. |
| 22 | 1.03 | Le serveur n'écoute que sur ton poste (`127.0.0.1`) par défaut. Les erreurs internes ne renvoient aucun détail. | Sécurité par défaut. |
| 23 | 1.04 | Tunnel : procédure rédigée avec Cloudflare `cloudflared` (sans compte), non exécutée. | Installer un programme sur ton poste te revient. |
| 24 | — | Tâches regroupées dans les commits (1.06 à 2.10 ensemble, 3.01 à 3.10 ensemble) au lieu d'un commit par tâche. | Les fichiers étaient imbriqués ; chaque commit passe `pnpm verifier`. |
| 26 | 1.05 | (13 nov., après le mode autonome, plan validé par le fondateur) Publication de l'agent par script (`pnpm agent:publier`) avec la bibliothèque officielle `@elevenlabs/elevenlabs-js` (MIT, déjà dans la liste de l'ADR 0012). Le coût d'un appel n'est pas enregistré : ElevenLabs le donne en crédits, pas en euros. | Configuration versionnée ; pas de faux montant en euros. |
| 25 | — | Les schémas Zod des outils sont dans `backend/` et non dans `shared/` comme prévu par API.md. | Seul le backend les utilise aujourd'hui ; à déplacer quand le dashboard en aura besoin. |

## 3. Ce qui tourne avec de faux fournisseurs

| Brique | Ce qui est utilisé aujourd'hui | Pour brancher le vrai |
|---|---|---|
| **Agent vocal** (ElevenLabs) | Aucun. Le script `pnpm demo:appel` et le banc `pnpm test:appels` jouent le rôle de l'agent. Prompt et outils prêts dans `voice-agent/`. | Suivre [BRANCHER_ELEVENLABS.md](BRANCHER_ELEVENLABS.md) : le code (publication, webhook de fin d'appel) est écrit mais pas encore essayé avec un vrai compte. |
| **Téléphonie** (Twilio) | Aucune. Les numéros sont fictifs (plages réservées à la fiction). | Compte Twilio, numéro 04, renvoi d'appel depuis ton mobile (tâche 1.10). |
| **SMS** | `FauxSms` : rien n'est envoyé ; le texte est enregistré dans la table `notifications` et visible sur `/dev/notifications`. | Écrire l'adaptateur Twilio (interface `FournisseurSms`), puis `SMS_FOURNISSEUR=twilio`. |
| **E-mail** | `FauxEmail` : idem (le lien de connexion au tableau de bord se lit sur `/dev/notifications`). | Écrire l'adaptateur Brevo, puis `EMAIL_FOURNISSEUR=brevo`. |
| **Google Agenda** | `AgendaLocal` : les événements de l'artisan sont dans notre table `agenda_local_evenements`. | Projet Google Cloud + écran de consentement OAuth, puis adaptateur `FournisseurAgenda` (tâches 2.03 et 2.04). Le chiffrement des jetons est déjà écrit et testé. |
| **Géocodage** | `FauxGeocodeur` : une table de 18 communes (pilote + Lyon, Grenoble, Paris). | Rien à créer : mettre `GEOCODAGE_FOURNISSEUR=geoplateforme` dans `.env` (service public gratuit, sans clé). L'adaptateur a été essayé le 13 novembre sur 3 adresses fictives : il répond correctement. |
| **Base de données** | PostgreSQL embarqué (dossier `.bdd-locale/`). | Pointer `DATABASE_URL` vers le PostgreSQL de l'hébergeur (tâche 5.04). |
| **Dashboard** | Page provisoire servie par le backend (`/app`). | Écrire le dashboard Next.js sur la même API. |

## 4. À faire par le fondateur (dans l'ordre)

1. **Relire ce journal** (§2) et les ADR [0013](decisions/0013-base-locale-embarquee.md) et [0014](decisions/0014-connexion-et-tableau-de-bord-provisoires.md), puis dire ce que tu valides ou veux changer.
2. **Essayer le produit en local** (10 minutes, rien à installer) : voir le récapitulatif ou le [README](../README.md).
3. **Installer `cloudflared`** et tester le tunnel ([TUNNEL_HTTPS.md](TUNNEL_HTTPS.md)) — nécessaire seulement pour l'étape 4.
4. **Créer le compte ElevenLabs** (puis Retell pour la comparaison 1.05b) et brancher l'agent ([voice-agent/README.md](../voice-agent/README.md)). C'est le premier vrai test de la voix.
5. **Créer le compte Twilio**, acheter un numéro 04 (justificatifs : ADR 0003), tester le renvoi d'appel (tâche 1.10). Fournisseur de SMS à confirmer par la même occasion.
6. **Créer le projet Google Cloud** (API Calendar, écran de consentement OAuth) pour brancher le vrai agenda (2.03, 2.04).
7. **Créer un compte Brevo** (e-mails) et choisir l'adresse d'expédition.
8. **Choisir l'hébergeur** (Clever Cloud proposé) et créer le compte (5.04).
9. Hors technique : recruter les 3 artisans testeurs (5.01), faire relire les documents juridiques (5.02), créer la structure (5.03).

Pour chaque étape 4 à 8, je peux écrire l'adaptateur et te guider clic par clic : il me faut seulement que le compte existe et que la clé soit dans ton fichier `.env` (jamais dans le code, jamais dans la conversation).

## 5. Tâches sautées ou partielles

| Tâche | État | Raison |
|---|---|---|
| 1.04 | Partielle | Procédure écrite ; le test « une requête depuis l'extérieur atteint /sante » demande d'installer `cloudflared`. |
| 1.05 | Partielle | Prompt v0 et définition des outils versionnés ; les comptes ElevenLabs et Retell sont à créer. |
| 1.05b | Sautée | Comparaison de 30 appels réels : impossible sans comptes. |
| 1.10 | Sautée | Numéro Twilio et renvoi d'appel : compte, justificatifs et dépense nécessaires. |
| 1.06 à 1.11 | Faites, **testées en simulation** | Les critères « en appel réel » restent à vérifier avec le vrai agent. |
| 2.03, 2.04 | Partielles | Chiffrement des jetons prêt et testé ; OAuth Google et lecture du vrai agenda à faire (compte Google Cloud). |
| 4.01 | Partielle | Connexion faite ; Next.js non installé (interface provisoire). |
| 4.02 | Sautée | L'inscription en libre-service dépend de Google Agenda et de l'attribution d'un vrai numéro. |
| 4.05, 4.09, 4.10 | Partielles | Liste des RDV sans vue semaine ; administration en API seulement ; affichage mobile non essayé sur un téléphone. |
| 5.01 à 5.04, 5.07 à 5.10 | Non commencées | Demandent le fondateur (recrutement, juriste, société, hébergeur, pilote). |
| 5.06 | Partielle | 26 scénarios simulés au vert ; les 20 appels réels restent à faire. |

## 6. Problèmes connus

- **Rien n'a été testé avec une vraie voix, un vrai téléphone, un vrai SMS ni un vrai Google Agenda.** Tout ce qui est « au vert » l'est face à de faux fournisseurs.
- **Qualification par mots-clés** : une demande formulée de façon inhabituelle peut être classée « autre dépannage » ou « hors sujet ». Une urgence dite avec d'autres mots que ceux de FLUX_APPEL.md §4 peut ne pas être détectée. À surveiller dès les premiers appels réels ; la liste des mots se complète dans `qualification.ts`.
- **Géocodage réel et grandes villes** : pour Lyon, Paris et Marseille, le service public renvoie le code de l'arrondissement (ex. 69382), pas celui de la commune. Sans effet sur le pilote (Chambéry, Aix-les-Bains, Annecy), à traiter avant d'ouvrir ces villes. Un résultat unique peu sûr (score faible) est aujourd'hui accepté tel quel : l'agent relit l'adresse au client, mais un seuil serait plus prudent.
- **Adresse des pages** : ouvre le tableau de bord sur `http://localhost:4000/app` (et non `127.0.0.1`), sinon le lien de connexion ouvre une session sur une autre adresse et tu restes déconnecté.
- **Limite de demandes de lien de connexion** (5 par quart d'heure) gardée en mémoire : elle repart de zéro au redémarrage et ne se partage pas entre plusieurs serveurs. Suffisant pour le pilote.
- **Avertissement pendant les tests** : « Calling client.query() when the client is already executing a query is deprecated ». Il vient de la bibliothèque Prisma (pilote `pg`), pas de notre code ; sans effet aujourd'hui, à revoir quand `pg` passera en version 9.
- **PostgreSQL 18 en local, 16 prévu en production** : à revérifier au déploiement.
- **Acceptation d'une mission** : interruption reproduite et corrigée dans la transaction PostgreSQL, agenda local compris. La réconciliation avec Google reste à implémenter avant le pilote.
- **Plusieurs artisans dans une entreprise** : géré pour les créneaux, mais les formulations de l'agent utilisent le prénom du premier artisan. Sans importance pour le pilote (artisans solos).
- Si on ferme brutalement la fenêtre pendant `pnpm dev` ou les tests, un processus `postgres.exe` du projet peut rester ouvert. Sans gravité : il se ferme au redémarrage du poste.
- Le poste est très lent quand d'autres programmes saturent le processeur (`pnpm verifier` : de 1 à plus de 10 minutes).

### Parcours de rappel du tableau de bord — 8 décembre 2026

L’accueil donne priorité aux rappels et au prochain rendez-vous confirmé sur les 14 jours consultés. Les demandes urgentes arrivent en tête. Sur téléphone, le lien « Appeler » ouvre le composeur. L’artisan marque ensuite lui-même la demande comme traitée. Le contrôle dans Edge avec deux demandes fictives a vérifié l’ordre, la cible du lien, la disparition de la demande après traitement, le message de confirmation et l’absence de débordement horizontal au format testé. L’observation d’un artisan sur son propre téléphone reste à faire.

### Démonstration du tableau de bord — 8 décembre 2026

Les huit onglets existants utilisent des exemples isolés en mémoire dans le navigateur. Les rappels, les commissions et les réglages peuvent être modifiés pour la durée de la visite. La démo fonctionne sans base, sans compte et sans fournisseur. Parcours et limites dans [Interfaces de démonstration](INTERFACES_DEMO.md).
Le parcours Partenaires simule les invitations, les réponses, la suspension et la reprise dans le navigateur.

La démo inclut un rendez-vous passé pour tester la déclaration d’intervention, avec résultat, montant HT et règlement visibles ensuite sur la fiche. Le rendez-vous futur reste confirmé.
Lors de cette vérification, le scénario d’appel N6b a échoué une fois (aucune proposition de mission reçue). La relance complète a réussi avec 210 tests sur 210.

La vue semaine est expérimentée dans la démo avec les mêmes fiches que la liste. Elle regroupe les visites par date civile à Paris. La connexion à l’agenda réel reste à vérifier.

Le premier démarrage de la démo utilise un formulaire unique prérempli. Le nom enregistré se retrouve dans l’en-tête et les paramètres ; aucune configuration réelle n’est envoyée.

L’aperçu administrateur de la démo est en lecture seule. Les exemples reprennent les champs de l’API protégée. L’accès administrateur connecté reste à raccorder.

Les missions reçues de la démo montrent trois états en lecture seule. La visite confirmée existante sert d’exemple pour la mission acceptée. Les deux autres exemples ne contiennent pas de coordonnées.

La démo permet de répondre à une proposition via un lien local. Le créneau est vérifié dans la liste fictive avant toute confirmation simulée. La proposition expirée est consultable sans action. Aucun SMS n’est envoyé.

L’aperçu du SMS client est créé au moment de la confirmation fictive, avec le nom du partenaire et l’heure du rendez-vous. Refus et expiration ne produisent aucun SMS de confirmation.

À 375 px, le menu natif réduit la navigation de 164 à 82 px au-dessus du contenu dans le navigateur de test. Les principaux boutons font au moins 44 px de haut et les libellés de cases à cocher offrent une zone tactile agrandie. Essai sur téléphone physique restant.
Premier passage de pnpm verifier : collision de numéro fictif dans le test de reconnaissance client. Relance complète : 210 tests réussis.

Les numéros générés pour les tests utilisent des blocs distincts par processus Vitest et une attribution séquentielle. Le banc d’appels hors Vitest dispose de son propre bloc. Un test vérifie l’attribution des numéros fixes et mobiles.

Annulation à moins de deux heures : le test a reproduit la réponse trop tard sans demande enregistrée. Le backend crée désormais le rappel et le résumé de fin d’appel transmet le motif à l’artisan. Le rendez-vous et son événement sont maintenus.

Deux notifications de fin simultanées pouvaient déclencher une erreur serveur si l’appel n’existait pas encore. En cas de conflit, la fin d’appel reprend maintenant la ligne créée par l’autre requête. Vérification groupée : appel silencieux, raccroché et numéro inconnu.

Panne SMS sur le rappel de la veille : deux relances concurrentes pouvaient envoyer le même SMS. Une seule relance peut désormais reprendre la ligne en échec. Tant que l’envoi est en cours ou en échec, le rendez-vous reste éligible au rappel. La reprise automatique testée est celle du rappel planifié.

La réservation directe a été vérifiée avec un SMS normal, un fournisseur en panne au moment de confirmer et un numéro fixe. La consigne vocale et le flux d’appel utilisent explicitement sms_envoye pour annoncer le SMS. Le prompt n’a pas été publié.

### Recette des 10 et 11 décembre 2026

Résultat final de `pnpm verifier` : 22 fichiers, 222 tests réussis. Le banc a réussi ses 27 appels simulés. Le parcours de Julien, son isolation vis-à-vis de Sophie, les opérations de démo sur ordinateur et à 375 px et les essais de reprise sont détaillés dans [la matrice de recette](RECETTE_LOCALE.md).

Décisions prises pendant la recette :

- Rendez-vous, événement local et acceptation du partenaire sont enregistrés dans la même transaction. Une erreur SQL injectée après la réservation laissait auparavant **un rendez-vous confirmé**. Après correction il en reste zéro, puis un seul après reprise. Une proposition dont le partenariat est suspendu, bloqué ou en attente de nouvelles conditions ne peut plus être acceptée.
- Avant acceptation, la fiche du partenaire affiche uniquement les informations structurées nécessaires. Le texte dicté pouvait contenir une rue ou un e-mail. Les journaux HTTP utilisent le modèle de route, et la purge des textes anciens couvre aussi les appels sans transcription.
- La qualification normalise « œ » pour reconnaître le signal d'alerte déjà prévu. U2b reproduit la phrase qui recevait auparavant une réponse ordinaire.
- Un passage intermédiaire s'est arrêté sur le format de fichiers en cours d'édition. Après formatage, un passage a réussi 220 tests, avec deux fichiers absents car leurs processus n'ont pas démarré à temps. Un contrôle ciblé réussi a aussi signalé un retard à la fermeture d'un processus. La suite générale traite désormais un fichier à la fois sur sa base commune et garde toutes les assertions de concurrence. Le passage final des 22 fichiers a terminé avec le code 0. Le pilote PostgreSQL signale encore l'avertissement de compatibilité déjà connu.

### 11 décembre 2026 — priorité de l’artisan et apport d’affaires [3.05]

Deux cas reproduits avant correction lançaient une recherche de partenaire à tort. Dans le premier, une place venait de se libérer chez l’artisan appelé. Dans le second, le client avait déjà réservé chez lui. Le serveur vérifie maintenant la demande et les disponibilités avec les préférences du client avant transmission. Il traite une seule décision à la fois sur la même demande pour éviter qu’une réservation directe et une mission concurrentes aboutissent ensemble.

Cinq tests ajoutés dans le moteur, dont la recherche par numéro et l’accord de l’entreprise invitée. Les 37 tests du réseau et du tableau ciblés ont réussi. Résultat de pnpm verifier : 22 fichiers sur 22, 227 tests sur 227, types, lint et format réussis. Les 27 appels simulés inclus dans ce total ont aussi réussi séparément. Aperçu des 11 outils sans publication et réponse HTTP 200 de la démo locale et de ses trois ressources. L’avertissement du pilote PostgreSQL reste présent.

Les deux entreprises doivent déjà avoir un compte. L’inscription d’un confrère invité par lien reste à concevoir en 4.02. Le parcours connecté vérifie le suivi des commissions, sans transfert d’argent. Aucun appel ni envoi réel. Voir [le bilan et les limites](RECETTE_LOCALE.md).

### 11 décembre 2026 — inscription sur invitation privée [4.02]

- Le nouveau parcours fonctionne en développement et en test avec trois fournisseurs fictifs (SMS, e-mail et agenda). Le mobile français inconnu reçoit une invitation privée de 72 h. Le destinataire peut refuser. L’apporteur peut annuler. Le code envoyé à l’adresse de connexion vaut 15 minutes avec cinq essais. Un artisan déjà inscrit conserve le parcours d’invitation dans son tableau.
- Le serveur reprend le taux, la priorité et le mobile de l’offre. Il crée en une seule transaction l’entreprise, l’artisan, ses disponibilités, sa zone, ses prestations, son compte, sa session et le partenariat actif. La première mission demande encore le consentement du client, l’accord du partenaire et un créneau disponible. Choix locaux à relire dans [le guide](ATELIER_PARTENAIRE.md).
- Cinq tests ajoutés. Premier passage ciblé à 19/20, car le test tentait de lire en JSON la page HTML d’acceptation. Le test demande maintenant explicitement la réponse JSON. Deuxième passage à 20/20. Un premier passage général a atteint 231/232 avec un dépassement de délai du parcours complet et un retard de fermeture d’un processus de test. Aucune durée ni assertion n’a été assouplie.
- Lors du contrôle dans le navigateur, la connexion de l’atelier échouait. L’ouverture dans le même onglet et la politique de provenance limitée au même site permettent la soumission locale. Le test à l’écran a ensuite vérifié les deux tableaux, la confirmation client et les 24 € de part et d’autre sur 200 € HT à 12 %. Ajout de la saisie du règlement différé et d’une protection contre une réponse tardive de l’accueil recouvrant l’onglet choisi.
- Le guide et la boîte fictive servent uniquement aux exercices privés. Aucun SMS réel, accès à un agenda externe, compte fournisseur ou paiement. Les conditions commerciales restent à faire valider avant le pilote.
- Contrôle final avec `pnpm verifier` lancé sans autre suite parallèle. Types, lint, format et **232 tests sur 232 dans 22 fichiers** réussis, sortie 0. Vitest a pris 188 secondes. Le pilote PostgreSQL signale toujours son avertissement de compatibilité.

### 14 décembre 2026 — réseau de partenaires partagé [3.08]

- Trois clients lancent simultanément une recherche. Le partenaire favori reçoit deux propositions et le suivant en reçoit une. Le serveur verrouille les entreprises candidates dans un ordre stable et recompte leurs propositions en attente dans la transaction. La recherche réutilise la connexion de cette transaction.
- Deux autres clients sollicitent le même créneau chez le même partenaire. Une acceptation aboutit. Pour l’autre client, deux partenaires refusent successivement, puis le quatrième accepte. Chaque client reçoit une confirmation fictive. Pour deux interventions réglées de 200 € HT, les commissions dues sont respectivement de 20 € à 10 % et de 25 € à 12,5 %.
- Les deux cas se rejouent avec `pnpm exec vitest run backend/src/dispatch/moteur.test.ts -t "réseau simultané"`. Les appels, les agendas et les SMS sont simulés sur une base PostgreSQL temporaire.
