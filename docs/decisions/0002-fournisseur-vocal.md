# ADR 0002 — Fournisseur d'agent vocal

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06
- **Détails et sources** : [COMPARATIF_FOURNISSEURS.md](../COMPARATIF_FOURNISSEURS.md)

## Contexte
Le cahier des charges interdit de développer un moteur vocal. Il faut un agent qui parle bien français, accepte un numéro français, appelle nos outils HTTP de manière fiable, sache transférer l'appel vers l'artisan, et soit documentable côté RGPD. Le fondateur est débutant. Le budget API du pilote est de 50 à 150 €/mois.

## Options (synthèse)
| | ElevenLabs Agents | Retell AI | Vapi | LiveKit Agents + Cloud |
|---|---|---|---|---|
| Coût d'un appel de 3 min, téléphonie comprise | ≈ 0,24 € | ≈ 0,24 € | ≈ 0,25 € | ≈ 0,09 € (+ forfait de 50 $/mois) |
| Mise en route pour un débutant | Très simple (no-code, import Twilio natif) | Simple (numéro FR en SIP) | Moyenne (API-first) | Difficile (code à opérer) |
| Outils vers notre backend | Webhooks, secret Bearer ; HMAC sur le post-appel | **HMAC signé**, nouvelles tentatives, timeout réglable | HMAC, timeout uniquement via l'API | Libre (code) |
| Transfert à chaud vers l'artisan | Oui (conférence Twilio + message à l'artisan) | Oui | Twilio uniquement, signalé peu fiable | Oui |
| RGPD | DPA public, **certifié DPF**, rétention réglable jusqu'à 0 ; données aux États-Unis | DPA + CCT, rétention réglable, **aucun service dans l'UE** | Région UE seulement sur devis ; pas de DPF | **Région UE en libre-service** |

## Décision proposée
**ElevenLabs Agents** pour la démo et le pilote (plan Creator, environ 22 $/mois), **Retell AI en plan B**.
- Avant de figer le choix : un **test comparatif de 30 appels en français** (accent savoyard, bruit de chantier, téléphones et adresses dictés) sur les deux plateformes, avec mesure de la latence et de la qualité de transcription. C'est la tâche 1.05 de la ROADMAP, étendue.
- Pour rester indépendant du fournisseur, le backend ne dépend pas de son format. Une **couche d'adaptation** (`voice-agent/adapters/elevenlabs` et `retell`) traduit les requêtes d'outils et les webhooks vers notre format interne ([API.md](../API.md)).
- **LiveKit (région UE)** est la trajectoire V2 si un traitement dans l'UE devient exigé, ou au-delà d'environ 2 000 min/mois.
- **Vapi est écarté.**

## Conséquences
- + Mise en route la plus rapide ; facture simple ; voix françaises de référence (à confirmer par les tests).
- − Données hébergées aux États-Unis (DPF + DPA) : à mentionner dans la politique de confidentialité. La résidence UE n'existe qu'en offre Enterprise.
- − Le timeout des server tools n'est pas documenté : le backend doit répondre en **< 1,5 s** (objectif p95), ce qui est de toute façon notre cible.
- − La vérification d'authenticité des appels d'outils repose sur un secret Bearer (pas de HMAC sur les outils) : secret long, rotation, HTTPS obligatoire.
- Le numéro français passe par **Twilio** (import natif), voir [ADR 0003](0003-telephonie.md).
