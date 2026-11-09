# Secrétaire téléphonique IA pour artisans

SaaS B2B qui répond au téléphone à la place de l'artisan, 24 h/24 : il comprend la demande, consulte l'agenda, pose le rendez-vous et, si l'artisan est complet, **transmet l'intervention à un artisan partenaire de confiance**, avec suivi de la commission d'apport d'affaires.

- **Cible** : artisans du dépannage et du bâtiment. **Pilote** : plomberie et chauffage à Aix-les-Bains, Chambéry et Annecy.
- **État** : **Phase 0** (documentation et choix techniques). **Aucun code applicatif n'est écrit à ce stade** : le développement démarre après la validation des documents.

## Par où commencer

| Je veux… | Lire |
|---|---|
| Comprendre le besoin | [docs/CAHIER_DES_CHARGES.md](docs/CAHIER_DES_CHARGES.md) puis [docs/PRD.md](docs/PRD.md) |
| Voir l'architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Savoir comment l'agent parle au client | [docs/FLUX_APPEL.md](docs/FLUX_APPEL.md) |
| Comprendre la recherche de partenaires | [docs/MOTEUR_DISPATCH.md](docs/MOTEUR_DISPATCH.md) |
| Voir la base de données | [docs/MODELE_DONNEES.md](docs/MODELE_DONNEES.md) |
| Voir les endpoints et les outils de l'agent | [docs/API.md](docs/API.md) |
| Connaître les obligations RGPD et juridiques | [docs/RGPD_ET_JURIDIQUE.md](docs/RGPD_ET_JURIDIQUE.md) |
| Savoir ce qu'on fait ensuite | [docs/ROADMAP.md](docs/ROADMAP.md) |
| Savoir comment on teste | [docs/TESTS.md](docs/TESTS.md) |
| Choix des fournisseurs et coûts | [docs/COMPARATIF_FOURNISSEURS.md](docs/COMPARATIF_FOURNISSEURS.md), [docs/COUTS_ET_RENTABILITE.md](docs/COUTS_ET_RENTABILITE.md) |
| Ce qu'on réutilise de l'open source | [docs/AUDIT_DEPOTS.md](docs/AUDIT_DEPOTS.md), [docs/BRIQUES_OPEN_SOURCE.md](docs/BRIQUES_OPEN_SOURCE.md) |
| Les décisions techniques | [docs/decisions/](docs/decisions/README.md) (ADR) |
| Les règles pour Claude Code | [CLAUDE.md](CLAUDE.md) |

## Organisation du dépôt

```
backend/       API TypeScript : centre de décision (outils de l'agent, calendrier, dispatch, notifications)
shared/        Types et schémas partagés (paquet @secretaire/shared)
frontend/      Dashboard web (artisan, partenaire, admin)
voice-agent/   Prompts et configuration de l'agent vocal hébergé (aucun moteur vocal)
infra/         Postgres local, déploiement, sauvegardes
scripts/       Scripts utilitaires
tests/         Scénarios d'appels simulés et données de test
docs/          Toute la documentation, dont les ADR dans docs/decisions/
research/      Dépôts tiers clonés pour l'audit — ignoré par git, jamais utilisé dans le code
```

## Installation

Prérequis : **Node.js 24** et **pnpm 12** (`npm install -g pnpm@12.18.0`).

```bash
pnpm install
```

```bash
pnpm verifier
```

`pnpm verifier` lance la vérification des types, ESLint, Prettier et les tests. La liste complète des commandes est dans [CLAUDE.md](CLAUDE.md#commandes).

## Configuration

Les secrets ne sont **jamais** versionnés. Copier [.env.example](.env.example) en `.env` et le remplir localement.
