# Secrétaire téléphonique IA pour artisans

SaaS B2B qui répond au téléphone à la place de l'artisan, 24 h/24 : il comprend la demande, consulte l'agenda, pose le rendez-vous et, si l'artisan est complet, **transmet l'intervention à un artisan partenaire de confiance**, avec suivi de la commission d'apport d'affaires.

- **Cible** : artisans du dépannage et du bâtiment. **Pilote** : plomberie et chauffage à Aix-les-Bains, Chambéry et Annecy.
- **État (13 novembre 2026)** : le backend est écrit et testé pour les phases 1 à 3 (appel, agenda, partenaires) et une partie de la phase 4 (tableau de bord provisoire). **Tout tourne encore avec de faux fournisseurs** : aucun vrai appel, SMS ou Google Agenda n'a été branché. Voir [docs/JOURNAL_AUTONOME.md](docs/JOURNAL_AUTONOME.md).

## Par où commencer

| Je veux… | Lire |
|---|---|
| Comprendre le besoin | [docs/CAHIER_DES_CHARGES.md](docs/CAHIER_DES_CHARGES.md) puis [docs/PRD.md](docs/PRD.md) |
| Voir l'architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Savoir comment l'agent parle au client | [docs/FLUX_APPEL.md](docs/FLUX_APPEL.md) |
| Comprendre la recherche de partenaires | [docs/MOTEUR_DISPATCH.md](docs/MOTEUR_DISPATCH.md) |
| Tester l'invitation par SMS jusqu'à la commission | Lancer `pnpm demo:partenaire` puis suivre [l'atelier guidé](docs/ATELIER_PARTENAIRE.md) |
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

## Essayer en local (aucun compte, aucune dépense)

Rien d'autre à installer : la base de données est embarquée (pas de Docker).

1. Une seule fois, créer le fichier de configuration local (secrets aléatoires, jamais versionnés) :
   ```bash
   pnpm initialiser
   ```
2. Démarrer la base et le serveur. Laisser ce terminal ouvert ; `Ctrl + C` pour arrêter.
   ```bash
   pnpm dev
   ```
   Attendre la ligne `Server listening at http://127.0.0.1:4000`.
3. Dans un **second terminal**, simuler un appel (le script joue le rôle de l'agent vocal) :
   ```bash
   pnpm demo:appel
   ```
   Variantes : `pnpm demo:appel -- message`, `pnpm demo:appel -- partenaire`, `pnpm demo:appel -- gaz`.
4. Voir les SMS et e-mails que les faux fournisseurs auraient envoyés : <http://127.0.0.1:4000/dev/notifications>
5. Ouvrir le tableau de bord : <http://localhost:4000/app> (bien `localhost`). Saisir `julien@demo.invalid`, puis ouvrir la page de l'étape 4, copier le lien de connexion (`http://localhost:4000/auth/callback?jeton=…`) et le coller dans le navigateur.
   Autres comptes de démonstration : `sophie@demo.invalid` (partenaire à Aix-les-Bains), `marc@demo.invalid` (partenaire à Annecy).
6. Rejouer les 27 scénarios d'appel de [docs/TESTS.md](docs/TESTS.md) :
   ```bash
   pnpm test:appels
   ```

## Configuration

Les secrets ne sont **jamais** versionnés. `pnpm initialiser` crée le fichier `.env` local ; [.env.example](.env.example) liste toutes les variables, sans aucune valeur réelle.
