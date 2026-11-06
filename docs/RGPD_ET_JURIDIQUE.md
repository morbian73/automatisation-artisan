# RGPD et points juridiques

> Statut : **Proposé**. Ce document est une **analyse de cadrage, pas un avis juridique**.
> Les points marqués **⚖️ Avis juriste** doivent être validés par un avocat ou un juriste (RGPD / droit commercial) **avant le pilote**.
> Dernière mise à jour : 2026-11-06.

## 1. Rôles des acteurs (qui est responsable de quoi)

| Traitement | Responsable de traitement | Sous-traitant |
|---|---|---|
| Réponse aux appels et gestion des RDV des clients d'un artisan | **L'artisan** (son entreprise) | **Nous (la plateforme)** — art. 28 RGPD |
| Transmission d'une demande à un partenaire | L'artisan apporteur (transmission), puis **le partenaire** devient responsable des données reçues | Nous |
| Gestion des comptes artisans, facturation SaaS, statistiques de la plateforme, sécurité | **Nous** | Hébergeur, fournisseur d'e-mail… |
| Voix, transcription, LLM, téléphonie, SMS | — | Nos **sous-traitants ultérieurs** (fournisseur vocal, LLM, opérateur téléphonique, SMS) |

Conséquences :
- Un **contrat de sous-traitance (DPA, art. 28)** est annexé aux CGV signées par chaque artisan.
- Une **liste publique des sous-traitants ultérieurs** est tenue à jour, avec information préalable des artisans en cas de changement.
- ⚖️ **Avis juriste** : qualification exacte du rôle de la plateforme dans le réseau de partenaires (sous-traitant, ou responsable conjoint pour le dispatch, puisque c'est nous qui choisissons à qui envoyer la demande ?).

## 2. Information des appelants

### 2.1 Information « vous parlez à une IA »
- **AI Act (règlement UE 2024/1689), art. 50 §1** : les systèmes d'IA destinés à interagir directement avec des personnes doivent être conçus pour que celles-ci sachent qu'elles interagissent avec une IA. Ces obligations de transparence s'appliquent à partir du **2 août 2026**.
- Mise en œuvre : la **première phrase** de l'agent annonce « assistant virtuel » ([FLUX_APPEL.md](FLUX_APPEL.md) §3.1). L'agent ne prétend jamais être une personne, même si on le lui demande.
- ⚖️ **Avis juriste** : vérifier l'état exact du calendrier d'application de l'art. 50 (propositions de report de type « omnibus numérique ») et si une formulation précise est attendue.

### 2.2 Information RGPD (art. 13) — approche « par niveaux »
- **Oral, niveau 1** (première réplique) : identité de l'entreprise, assistant virtuel, appel transcrit pour traiter la demande.
- **Niveau 2** : lien vers la politique de confidentialité dans le SMS de confirmation et sur la page de l'artisan (finalités, base légale, durées, droits, destinataires, transferts hors UE, contact).
- Le client peut demander un humain ou un simple message (droit d'opposition pratique).

## 3. Enregistrements, transcriptions et durées de conservation

### 3.1 Enregistrement audio — décision à prendre ([ADR 0010](decisions/0010-conservation-audio.md))
| Option | Avantages | Inconvénients |
|---|---|---|
| **A. Pas d'audio conservé** (transcription + résumé seulement) — **recommandée** | RGPD plus simple, moins de risques, coût de stockage nul. | Pas d'écoute possible en cas de litige ou pour analyser la qualité de la voix. |
| B. Audio conservé 30 jours, pilote uniquement | Débogage et qualité. | Information spécifique (« cet appel est enregistré »), droit d'opposition, sécurisation, purge vérifiée chez le fournisseur. |

Les repères de la CNIL sur l'enregistrement des appels (pratiques de centres d'appels) : information préalable, possibilité de s'opposer, conservation limitée (de l'ordre de **6 mois au maximum** pour les enregistrements, **1 an** pour les documents d'analyse). ⚖️ **Avis juriste** : confirmer que ces repères s'appliquent à notre cas et choisir la base légale (intérêt légitime vs consentement).

### 3.2 Durées de conservation proposées

| Donnée | Durée proposée | Justification |
|---|---|---|
| Audio (si option B) | 30 jours | Qualité pendant le pilote. |
| Transcription brute | **90 jours** | Contrôle qualité, contestation ; peut contenir des données imprévues. |
| Résumé structuré de l'appel | Durée de la relation + 3 ans | Suivi client de l'artisan (repère CNIL pour les prospects/clients). |
| Fiche client, demandes, RDV | 3 ans après le dernier contact | Idem. |
| Interventions, missions, commissions | 10 ans pour les pièces comptables ; sinon 5 ans (prescription commerciale) | Code de commerce, art. L123-22 ; preuves en cas de litige de commission. |
| Journaux techniques | 6 mois à 1 an | Sécurité. |
| Messages « faux appel » / démarchage | 30 jours | Aucune utilité au-delà. |

Côté fournisseurs : **désactiver ou minimiser** la rétention de l'audio et des transcriptions chez le fournisseur vocal et le LLM (option « zero retention » / suppression via API), et le vérifier. Voir [COMPARATIF_FOURNISSEURS.md](COMPARATIF_FOURNISSEURS.md).

## 4. Données personnelles stockées

Voir le détail par table dans [MODELE_DONNEES.md](MODELE_DONNEES.md) §4. En résumé : identité, téléphone, adresse, description du problème, transcriptions, historique des RDV. **Aucune donnée bancaire** au MVP.
- Risque particulier : le client peut évoquer spontanément des données sensibles (santé : « mon mari est handicapé », situation de vulnérabilité). Le résumé ne garde que l'information utile, sous la forme « personne vulnérable : oui ». La transcription est purgée à 90 jours.
- Minimisation dans le dispatch : le partenaire ne voit l'adresse exacte et le téléphone qu'**après acceptation**.

## 5. Bases légales (proposition)

| Finalité | Base légale proposée |
|---|---|
| Traiter la demande du client et prendre un RDV | **Mesures précontractuelles** prises à la demande de la personne (art. 6.1.b) |
| Transmettre la demande à un partenaire | **Consentement** oral explicite, horodaté (art. 6.1.a), ou mesures précontractuelles — ⚖️ **Avis juriste** |
| SMS de confirmation et de rappel | Mesures précontractuelles / contractuelles (messages transactionnels, pas de prospection) |
| Transcription pour qualité et preuve | Intérêt légitime (art. 6.1.f), avec droit d'opposition |
| Gestion des comptes artisans, facturation | Contrat |
| Amélioration du service (statistiques anonymisées) | Intérêt légitime |
| **Aucun** usage des données des appelants pour entraîner des modèles | — (à garantir contractuellement auprès des fournisseurs) |

## 6. Sous-traitants hors UE et transferts

Les fournisseurs vocaux, LLM et téléphoniques étudiés sont souvent **américains**. Pour chacun :
1. Signer le **DPA** du fournisseur.
2. Vérifier le mécanisme de transfert : certification **EU-US Data Privacy Framework** (décision d'adéquation de juillet 2023, validée par le Tribunal de l'UE en septembre 2025, un pourvoi reste possible) et/ou **clauses contractuelles types** (CCT).
3. Préférer les **régions UE** quand elles existent (hébergement, LLM, STT/TTS).
4. Documenter une **analyse d'impact des transferts** (TIA) simplifiée.
5. Lister ces sous-traitants dans la politique de confidentialité et le registre.

⚖️ **Avis juriste** : validité des transferts au moment du lancement (le DPF reste sous la menace d'une invalidation par la CJUE) et plan de repli.

## 7. Documents et registres à produire

| Document | Pour qui | Statut |
|---|---|---|
| Registre des traitements (art. 30) — en tant que responsable **et** en tant que sous-traitant | Nous | À rédiger (modèle CNIL) |
| DPA artisan ↔ plateforme (annexe aux CGV) | Artisans | ⚖️ Avis juriste |
| CGV / CGU SaaS | Artisans | ⚖️ Avis juriste |
| Politique de confidentialité des appelants | Clients finaux | À rédiger |
| Liste des sous-traitants ultérieurs | Public | À rédiger |
| Analyse d'impact (AIPD/DPIA) | Nous | ⚖️ Avis juriste — probablement recommandée (technologie innovante, traitement de conversations, possibles personnes vulnérables) |
| Procédure de violation de données (72 h CNIL) | Nous | À rédiger |
| Procédure d'exercice des droits (accès, effacement) | Nous + artisans | À rédiger ; outil d'export/suppression par client prévu au dashboard |

## 8. Téléphonie et SMS

- Attribution de numéros français : obligations d'identification du titulaire (règles ARCEP et de l'opérateur). Voir [COMPARATIF_FOURNISSEURS.md](COMPARATIF_FOURNISSEURS.md).
- SMS : uniquement **transactionnels** (confirmation, rappel, mission). Gestion du **STOP** pour les rappels. Pas de prospection sans consentement préalable (art. L34-5 du CPCE).
- Renvoi d'appel depuis le numéro de l'artisan : c'est lui qui le configure chez son opérateur ; il reste titulaire de son numéro.

## 9. Volet commercial : commission d'apport d'affaires

### 9.1 Cadre
- Relation **entre deux artisans** : l'apporteur (artisan initial) présente un client ; le partenaire réalise l'intervention, l'encaisse et doit une commission à l'apporteur.
- Formalisation : **contrat d'apport d'affaires type** signé (électroniquement) lors de l'activation d'un partenariat. Il précise : taux ou forfait, assiette (montant HT encaissé), fait générateur (intervention réalisée **et** payée), délai de paiement, durée et non-exclusivité, client « attribué » (nouvelle demande ou toute la relation future ?), absence de responsabilité de l'apporteur sur les travaux, résiliation, litiges.
- Le partenaire doit être **assuré** (RC Pro, et décennale si travaux concernés). On demande l'attestation dans le profil et on l'affiche à l'apporteur. ⚖️ **Avis juriste** sur la responsabilité de l'apporteur et de la plateforme en cas de sinistre.

### 9.2 Facturation (MVP : suivi uniquement)
- L'**apporteur facture** la commission au partenaire. Mentions obligatoires, TVA si l'apporteur y est assujetti (sinon mention « TVA non applicable, art. 293 B du CGI » pour une micro-entreprise en franchise).
- La plateforme **enregistre** les commissions (prévue → due → payée) et peut générer un **récapitulatif mensuel** qui aide à facturer. Elle n'émet aucune facture et ne fait transiter aucun fonds au MVP (hors périmètre).
- Facturation électronique obligatoire : réception par toutes les entreprises à partir de **septembre 2026**, émission obligatoire pour les TPE/micro-entreprises à partir de **septembre 2027**. À intégrer quand la facturation des commissions sera outillée. ⚖️ **Avis juriste / expert-comptable**.

### 9.3 Statut de la plateforme
- Si la plateforme prélève un jour des frais de mise en relation, elle peut devenir **opérateur de plateforme en ligne** : obligations d'information loyale (Code de la consommation, art. L111-7) et, selon le cas, **déclaration DAC7** des revenus des prestataires à l'administration fiscale. ⚖️ **Avis juriste**.
- Ne pas prélever de frais de transaction au MVP limite ce risque.

## 10. Liste de contrôle avant le pilote

- [ ] DPA signés avec chaque fournisseur (voix, LLM, téléphonie, SMS, hébergeur).
- [ ] Rétention fournisseur minimisée et vérifiée.
- [ ] Annonce « assistant virtuel + transcription » dans l'accueil.
- [ ] Politique de confidentialité en ligne et lien dans les SMS.
- [ ] Registre des traitements rédigé.
- [ ] CGV + DPA artisan validés par un juriste.
- [ ] Contrat type d'apport d'affaires validé par un juriste.
- [ ] Purges automatiques (transcriptions à 90 jours) testées.
- [ ] Décision ADR 0010 (audio) prise.
