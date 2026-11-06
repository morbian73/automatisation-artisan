# ADR 0012 — Briques open source retenues

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06
- **Détails** : [BRIQUES_OPEN_SOURCE.md](../BRIQUES_OPEN_SOURCE.md)

## Contexte
Le produit complet n'existe pas en open source, mais les briques génériques (serveur, validation, base de données, files de tâches, agenda, authentification, interface) existent sous forme de bibliothèques maintenues. Le fondateur est débutant : il faut **peu de briques, bien choisies**, sous licence permissive, actives (commit de moins de 12 mois).

## Options
1. Assembler beaucoup de morceaux spécialisés (Novu, XState, BullMQ + Redis, Cal.com auto-hébergé…) → puissant, mais beaucoup de services à opérer et à apprendre.
2. **Un socle minimal** de bibliothèques mûres ; on écrit nous-mêmes le cœur métier (créneaux, outils, dispatch, commissions).
3. Tout écrire à la main → perte de temps et risques (authentification, fuseaux horaires).

## Décision proposée
**Option 2.** Liste fermée :
- **Backend** : Fastify, Zod, Prisma (PostgreSQL 16), pg-boss, Luxon, @googleapis/calendar, Better Auth, @elevenlabs/elevenlabs-js (ou retell-sdk), twilio-node, Vitest.
- **Frontend** : Next.js, shadcn/ui + Tailwind, TanStack Table, FullCalendar (standard, sans plugins premium), React Email.
- **Services publics** : Géoplateforme IGN (géocodage), geo.api.gouv.fr (communes).
- **E-mail** : API REST Brevo.
- **Inspiration uniquement** : Cal.diy `slots.ts` (MIT, adaptable avec notice), LiveKit `frontdesk` (Apache-2.0), openai-agents-js `realtime-twilio` (MIT), OCA Field Service / ERPNext / Easy!Appointments (copyleft, lecture seule).

Toute nouvelle dépendance hors de cette liste demande une justification dans la PR (licence, dernier commit, pourquoi on ne peut pas s'en passer). On ajoute un nouvel ADR si elle est structurante.

## Conséquences
- + Un seul service à opérer (PostgreSQL), aucune licence copyleft dans le code, peu de concepts à apprendre.
- + Fichier `THIRD_PARTY_NOTICES.md` à tenir à jour si du code MIT est adapté (Cal.diy).
- − Le calcul des créneaux et le dispatch restent à écrire et à tester soigneusement.
- − Dépendance à des services américains pour la voix et les SMS (voir [RGPD_ET_JURIDIQUE.md](../RGPD_ET_JURIDIQUE.md)).
