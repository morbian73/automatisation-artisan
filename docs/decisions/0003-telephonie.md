# ADR 0003 — Téléphonie et SMS

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06
- **Détails et sources** : [COMPARATIF_FOURNISSEURS.md](../COMPARATIF_FOURNISSEURS.md) §2 à §5

## Contexte
Chaque artisan doit être joignable via l'assistant **sans changer de numéro**. Il faut aussi transférer certains appels vers son mobile et envoyer des SMS de confirmation. Pilote en Savoie et Haute-Savoie (zone 04). Le fondateur n'a pas encore de société. L'agent vocal proposé est ElevenLabs (import natif Twilio).

## Options
| | Twilio | Zadarma | OVHcloud Telecom | Telnyx |
|---|---|---|---|---|
| Numéro 04 | 1,35 $/mois | 2 à 4 €/mois | 1 €/mois + 4 €/canal | Tarifs FR non publiés |
| Intégration agent vocal | **Native** (ElevenLabs, Retell, Vapi) | SIP (guide Vapi), échecs en entrant signalés | SIP REGISTER obligatoire → SBC à opérer | SIP, guides disponibles |
| SMS | 0,0798 $, sender alphanumérique | — | 0,06 € | ? |
| Sans société | Oui (bundle « Particulier ») | Oui | Probablement non | Présence en France requise |

## Décision proposée
**Twilio** pour la démo et le pilote :
- **Démo** : appel web depuis la console de l'agent, puis un **04 Twilio au nom du fondateur** (bundle « Particulier » : pièce d'identité + justificatif d'adresse en France ; compte payant).
- **Pilote** : **un 04 par artisan**, bundle **au nom de chaque artisan** (le titulaire d'un numéro doit être son utilisateur final). L'artisan active un **renvoi conditionnel** (`**004*` ou `**61*` / `**62*` / `**67*`) de son mobile vers ce 04.
- **SMS** : sender **alphanumérique** Twilio (ex. le nom court de l'entreprise), messages **transactionnels uniquement**, sans accents ni emojis si possible. L'artisan est notifié par e-mail ; SMS à l'artisan seulement pour les urgences et les missions.
- **Plan B** : Zadarma (tester l'entrant tôt), puis OVHcloud derrière un SBC, si l'on veut un opérateur 100 % français.
- **Production** : société + profil ISV Twilio ; étudier Elastic SIP Trunking (−40 % sur l'entrant) et un fournisseur SMS français si le volume grossit.

## Conséquences
- + Intégration la plus simple et la plus documentée ; coût de la téléphonie ≈ 10 à 12 € par artisan et par mois (SMS compris).
- − Twilio est une société américaine : DPA à signer, à inscrire au registre.
- − À vérifier avec le premier artisan : acceptation de l'**extrait RNE** à la place du K-bis ; stock de numéros 04 50 / 04 79 (un autre 04 reste légal).
- − **Risque de boucle** renvoi ↔ transfert : au MVP, le transfert est limité aux urgences, avec un délai court et un retour à l'agent ; l'appel entrant provenant du 04 lui-même est détecté. Testé à la tâche 1.10.
- − Le coût du renvoi (2ᵉ tronçon) est payé par l'artisan selon son forfait : à lui indiquer à l'inscription.
- Impact : variables `TWILIO_*` et `SMS_*` dans [.env.example](../../.env.example) ; tâches 1.10 et 5.03 de la [ROADMAP](../ROADMAP.md).
