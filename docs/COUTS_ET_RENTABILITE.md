# Coûts et rentabilité

> Estimations du **2026-11-06**, à partir des prix publics relevés dans [COMPARATIF_FOURNISSEURS.md](COMPARATIF_FOURNISSEURS.md) (sources datées en annexe). Prix **hors taxes**. Taux BCE du 06/11/2026 : **1 € = 1,1165 $**.
> Ce sont des **ordres de grandeur** : ils seront remplacés par les coûts réels mesurés pendant le pilote (métrique « coût par appel », [TESTS.md](TESTS.md) §5).

## 1. Hypothèses

| Poste | Hypothèse | Source |
|---|---|---|
| Durée d'un appel | 3 min | Énoncé |
| Voix ElevenLabs | 0,08 $/min (STT + TTS + orchestration) + LLM « mini » ≈ 0,003 $/min = **0,083 $/min** | Annexe A |
| Voix Retell | 0,055 + 0,008 (GPT-5 mini) + 0,015 (TTS) = **0,078 $/min** | Annexe A |
| Voix Vapi | 0,05 + 0,0099 + 0,0077 + 0,0146 = **0,082 $/min** | Annexe A |
| Voix LiveKit Cloud | ≈ **0,022 $/min** (hors forfait Ship de 50 $/mois, mutualisé entre tous les clients) | Annexe A |
| Téléphonie Twilio | Numéro 04 à 1,35 $/mois ; entrant 0,010 $/min (0,014 $ en SIP pour Retell et LiveKit) | Annexe B |
| Transfert vers l'artisan | 20 % des appels, 2 min, vers mobile FR à 0,0404 $/min | Annexe B |
| SMS | 1 SMS client par appel en moyenne, à 0,0798 $ (sender alphanumérique Twilio). L'artisan est notifié **par e-mail** (gratuit) ; SMS à l'artisan seulement pour les urgences | Annexe B |
| Résumé post-appel | Négligeable (< 0,01 $ par appel) | Estimation |

## 2. Coût d'un appel de 3 minutes

| Fournisseur | Voix + téléphonie | Avec 1 SMS |
|---|---|---|
| ElevenLabs + Twilio | **0,25 €** | **0,32 €** |
| Retell + Twilio (SIP) | 0,25 € | 0,32 € |
| Vapi + Twilio | 0,25 € | 0,32 € |
| LiveKit + Twilio (SIP) — V2 | 0,10 € | 0,17 € |

À ce volume, les trois plateformes hébergées coûtent pratiquement la même chose. Le choix se fait donc sur la qualité du français, la simplicité et le RGPD, pas sur le prix.

## 3. Coût mensuel pour un artisan à 100 appels/mois

| Poste | ElevenLabs + Twilio | LiveKit + Twilio (V2) |
|---|---|---|
| Voix (300 min) | 24,90 $ | 6,60 $ |
| Téléphonie (numéro + 300 min) | 4,35 $ | 5,55 $ |
| SMS clients (100) | 7,98 $ | 7,98 $ |
| Transferts (20 × 2 min) | 1,62 $ | 1,62 $ |
| **Total** | **38,85 $ ≈ 34,80 €** | **21,75 $ ≈ 19,50 €** (+ part du forfait Ship) |
| Variante 250 SMS (rappels la veille + SMS à l'artisan) | ≈ 45,50 € | ≈ 30,20 € |

**Le SMS est un poste important** (≈ 20 à 40 % du total). Leviers : notifier l'artisan par e-mail ou par notification web plutôt que par SMS ; textes sans accents ni emojis (sinon 2 segments facturés) ; fournisseur SMS français moins cher (OVH à 0,06 €, Brevo à ~0,045 €, à vérifier).

> Un artisan qui reçoit 100 appels par mois n'en fait passer qu'une **partie** par l'assistant (renvoi seulement si occupé, absent ou injoignable). Le volume réel par abonné sera mesuré pendant le pilote.

## 4. Coût selon le volume (ElevenLabs + Twilio, 1 SMS par appel, 20 % de transferts)

| Appels/mois | 50 | 100 | 150 | 200 | 300 |
|---|---|---|---|---|---|
| Coût variable | 18 € | 35 € | 52 € | 68 € | 102 € |
| *Même chose en V2 LiveKit* | *10 €* | *19 €* | *29 €* | *38 €* | *56 €* |

## 5. Comparaison avec les prix envisagés (39 / 69 / 119 € HT)

Avec un coût d'environ **0,34 € par appel**, un forfait **illimité n'est pas viable**. Il faut un **quota d'appels inclus** par offre, et un dépassement facturé (proposition : **0,45 € HT par appel** au-delà du quota).

| Offre | Prix HT | Quota proposé | Coût variable (ElevenLabs) | Marge brute | Marge brute en V2 (LiveKit) |
|---|---|---|---|---|---|
| Essentiel | 39 € | 50 appels | ≈ 18 € | **≈ 21 € (54 %)** | ≈ 29 € (74 %) |
| Pro | 69 € | 100 appels + réseau partenaires | ≈ 35 € | **≈ 34 € (50 %)** | ≈ 50 € (72 %) |
| Équipe | 119 € | 200 appels, plusieurs agendas | ≈ 68 € | **≈ 51 € (43 %)** | ≈ 81 € (68 %) |

Lecture :
- Avec 100 appels par mois sur l'offre Essentiel à 39 €, on serait **à peine à l'équilibre** (≈ 4 € de marge). L'offre Essentiel doit donc avoir un quota plus bas.
- Une marge brute de 45 à 55 % est **correcte pour un pilote**, mais faible pour un SaaS (la cible habituelle est supérieure à 70 %). Le passage à LiveKit (V2) ou une renégociation des tarifs au volume est le principal levier à moyen terme.
- **Non inclus** dans la marge brute :
  - les coûts fixes : hébergement, outils, forfait de la plateforme vocale, assurance RC Pro de la plateforme, juriste ;
  - les frais de paiement : environ 1,5 % + 0,25 € par prélèvement chez un prestataire de paiement, à vérifier lors du choix ;
  - le temps du fondateur ;
  - le support.

## 6. Coûts fixes estimés (mensuels)

| Poste | Estimation | Statut |
|---|---|---|
| Plateforme vocale (ElevenLabs Creator, puis Pro selon le volume) | 22 $ → 99 $ | Prix public |
| Hébergement PaaS UE (API + Next.js + PostgreSQL managé) | **20 à 40 €** | **Hypothèse non vérifiée** (ADR 0005) |
| E-mails transactionnels (Brevo, offre gratuite au départ) | 0 € | À vérifier |
| Nom de domaine, supervision des erreurs (offre gratuite) | ≈ 2 € | Estimation |
| Numéro de démo (Twilio, au nom du fondateur) | 1,35 $ | Prix public |
| **Total fixe** | **≈ 45 à 70 €** | |

Seuil de rentabilité (hors temps du fondateur et hors frais juridiques ponctuels) : **2 à 3 abonnés Pro** couvrent les coûts fixes.

## 7. Budget du pilote (cible : 50 à 150 €/mois)

| Scénario | Volume | Coût estimé |
|---|---|---|
| Pilote prudent : 3 artisans × 50 appels | 450 min | Voix ≈ 37 $ (Creator + dépassement) + téléphonie ≈ 9 $ + SMS ≈ 12 $ + transferts ≈ 2 $ ≈ **54 €** + tests de développement ≈ 7 € + hébergement 20 à 40 € ⇒ **≈ 80 à 100 €/mois** ✅ |
| Pilote chargé : 3 artisans × 100 appels | 900 min | Voix ≈ 102 $ (plan Pro) + téléphonie ≈ 13 $ + SMS ≈ 24 $ + transferts ≈ 5 $ ≈ **129 €** + hébergement ⇒ **≈ 150 à 170 €/mois** ⚠️ légèrement au-dessus |

Pour rester dans le budget : démarrer avec des quotas modestes, notifier l'artisan par e-mail, et faire les tests de développement en appel web (sans téléphonie).

## 8. Revenus de commission

- Au MVP, la plateforme **ne prélève rien** sur les commissions entre artisans. Elle les **enregistre** seulement (hors périmètre : redistribution automatique).
- Valeur pour l'abonné : une intervention transmise rapporte à l'apporteur par exemple 10 % de 150 € HT, soit **15 €**, ce qui suffit à justifier l'écart entre Essentiel et Pro.
- Piste ultérieure : frais de mise en relation par mission acceptée (par exemple 3 à 5 €). ⚠️ Cela ferait de la plateforme un « opérateur de plateforme en ligne » (obligations d'information, DAC7) : voir [RGPD_ET_JURIDIQUE.md](RGPD_ET_JURIDIQUE.md) §9.3.

## 9. Ce qu'il faut mesurer pendant le pilote

Coût réel par appel (factures fournisseur ÷ appels), durée moyenne réelle, nombre de SMS par appel, part des appels qui passent réellement par l'assistant, taux de transfert. Ces chiffres permettront de fixer les quotas définitifs et les prix de dépassement.
