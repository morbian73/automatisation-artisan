# ADR 0011 — Périmètre métiers : modèle générique, pilote plomberie-chauffage

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06

## Contexte
Le cahier des charges commence par les **plombiers** et prévoit les autres métiers plus tard. Le fondateur précise que la cible est **les artisans**, et que les métiers se rejoignent (plomberie et chauffage notamment). Le réseau de partenaires peut aussi mélanger les métiers (un plombier qui transmet un problème de chaudière à un chauffagiste).

## Options
1. Plomberie uniquement, en dur dans le code : rapide, mais à réécrire au deuxième métier.
2. **Modèle générique + un seul vertical configuré pour le pilote.**
3. Tous les métiers dès le MVP : dispersion, scripts non testés, qualité d'appel moyenne partout.

## Décision proposée
**Option 2.**
- Les tables `metiers`, `categories_intervention` (durée, règles d'urgence, questions) et `artisan_categories` sont des **données** : ajouter un métier ne demande aucun changement de code.
- Le prompt de l'agent = tronc commun + **module de qualification fourni par le backend** selon le métier de l'entreprise.
- **Pilote : plomberie + chauffage** (seuls métiers actifs, scripts et tests détaillés). Électricité, serrurerie et vitrerie sont pré-remplies mais inactives.
- Le dispatch filtre par **catégorie** et non par métier, ce qui permet naturellement le partenariat entre métiers.

## Conséquences
- + Extension sans réécriture ; positionnement « artisans » cohérent avec la vision à long terme du cahier des charges (§11).
- − Un peu plus de modélisation dès la Phase 1.
- − **Risque de dispersion** : la règle est de n'activer un nouveau métier qu'après avoir validé ses scénarios d'appels ([TESTS.md](../TESTS.md)) avec au moins un artisan testeur de ce métier.
