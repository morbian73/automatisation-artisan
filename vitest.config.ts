// Configuration des tests (Vitest). Lancer : pnpm test
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{backend,shared,frontend}/src/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/generated/**'],
    environment: 'node',
    // Démarre une base PostgreSQL temporaire pour les tests d'intégration.
    globalSetup: ['./backend/tests/preparation-globale.ts'],
    // Les suites partagent la base et certaines avancent l'horloge des tâches globales.
    // Les courses métier sont exercées explicitement dans les tests de chaque suite.
    fileParallelism: false,
    // Le poste de développement est parfois très chargé : on laisse de la marge.
    testTimeout: 30_000,
    hookTimeout: 180_000,
  },
});
