// Configuration ESLint (vérification du code). Voir CLAUDE.md, « Conventions de code ».
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    'research/',
    '**/node_modules/',
    '**/dist/',
    '**/coverage/',
    '**/.next/',
    '**/generated/',
    '.bdd-locale/',
  ]),

  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-console': 'warn',
    },
  },

  // Les fichiers JavaScript de configuration ne sont pas analysés avec les types.
  {
    files: ['**/*.{js,mjs}'],
    extends: [tseslint.configs.disableTypeChecked],
  },

  // Les scripts en ligne de commande affichent des messages : console autorisée.
  {
    files: ['scripts/**', 'backend/scripts/**', 'tests/**'],
    rules: { 'no-console': 'off' },
  },

  // Désactive les règles de mise en forme : c'est le rôle de Prettier.
  prettier,
]);
