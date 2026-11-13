# ADR 0014 — Connexion par lien magique « maison » et tableau de bord provisoire

- **Statut** : Proposé (décision prise en mode autonome le 2026-11-12, à relire par le fondateur)
- **Date** : 2026-11-12
- **Complète** : [ADR 0001](0001-langage-backend.md) (frontend Next.js) et [ADR 0012](0012-briques-open-source.md) (Better Auth)

## Contexte
La Phase 4 prévoit un dashboard Next.js (shadcn/ui, Tailwind) et l'authentification avec Better Auth. En mode autonome, sur un poste très lent, installer et configurer un second gros projet aurait consommé l'essentiel du temps, alors que l'objectif était d'obtenir un parcours complet et vérifiable : appel → rendez-vous ou mission → suivi par l'artisan.

## Options
1. Installer Next.js + shadcn/ui + Better Auth tout de suite → conforme aux ADR, mais long et risqué sans validation du fondateur à chaque étape.
2. S'arrêter à l'API, sans aucune interface → le fondateur ne peut rien voir sans outil technique.
3. **API complète + interface provisoire minimale servie par le backend + connexion par lien magique écrite à la main.**

## Décision proposée
**Option 3, à titre provisoire.**

- **Connexion** (`backend/src/comptes/`) : lien magique à usage unique (15 min), session de 30 jours dans un cookie `httpOnly` / `SameSite=Lax` (`Secure` hors développement). Seules les **empreintes** des jetons sont en base. Limite de 5 demandes par quart d'heure. Vérification de l'origine sur les requêtes de modification. Aucune dépendance ajoutée.
- **API du tableau de bord** (`backend/src/tableau/routes.ts`) : conforme à [API.md](../API.md) §3 pour l'essentiel, filtrée par l'entreprise de la session.
- **Interface provisoire** (`backend/src/tableau/page.ts`, adresse `/app`) : une page HTML et un script, sans outil de construction, avec une politique CSP stricte et aucune insertion de HTML à partir de données.

## Conséquences
- + Le fondateur peut se connecter et voir appels, demandes, rendez-vous, partenaires, missions, commissions et réglages dès maintenant.
- + Le futur dashboard Next.js utilisera la même API : rien à refaire côté backend.
- − L'authentification est du code de sécurité écrit par nous : couvert par des tests, mais **à faire relire**, et à remplacer par Better Auth si le fondateur confirme ce choix (points d'entrée isolés dans `comptes/auth.ts`).
- − L'interface provisoire est volontairement sommaire (pas de vue semaine, pas d'écran d'administration, pas d'inscription en libre-service).
- À décider par le fondateur : (a) garder ce socle et l'enrichir, ou (b) lancer le dashboard Next.js comme prévu ; garder la connexion maison ou passer à Better Auth.
