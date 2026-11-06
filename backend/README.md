# backend/

API centrale en **TypeScript / Node.js** (Fastify proposé) : **seul centre de décision** du produit.

Contiendra (à partir de la Phase 1) :
- `agent-tools` : les outils appelés par l'agent vocal (`/agent/tools/*`) ;
- `calendrier` : calcul des créneaux, réservation, Google Calendar ;
- `dispatch` : moteur de recherche de partenaires ;
- `notifications` : SMS et e-mails ;
- `auth`, `admin`, webhooks.

Références : [ARCHITECTURE.md](../docs/ARCHITECTURE.md), [API.md](../docs/API.md), [MOTEUR_DISPATCH.md](../docs/MOTEUR_DISPATCH.md), [MODELE_DONNEES.md](../docs/MODELE_DONNEES.md).

*Vide en Phase 0 : aucun code applicatif n'est écrit avant la validation des documents.*
