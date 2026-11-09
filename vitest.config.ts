// Configuration des tests (Vitest). Lancer : pnpm test
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{backend,shared,frontend}/src/**/*.test.ts'],
    environment: 'node',
  },
});
