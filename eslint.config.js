import js from '@eslint/js'
import eslintConfigPrettier from 'eslint-config-prettier/flat'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['**/dist', '**/coverage', 'test-results', 'e2e/.demo', 'api/src/generated']),
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['api/**'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  // Architecture boundaries (SPEC section 3): the schema is the shared
  // contract and depends on nothing else; the runtime never imports the editor.
  {
    files: ['src/schema/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/editor/**',
                '**/runtime/**',
                '**/data/**',
                '**/app/**',
                '**/auth/**',
                '**/auth',
                'react',
                'react-*',
              ],
              message:
                'src/schema is the shared contract and must not depend on other layers or React.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/runtime/**/*.{ts,tsx}', 'src/data/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/editor/**', '**/app/**', '**/auth/**', '**/auth'],
              message:
                'The runtime and data layer must not import the editor, the accounts or the app shell.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/editor/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/app/**', '**/auth/**', '**/auth'],
              message:
                'The editor must not import the app shell or the accounts; the shell passes in what it needs.',
            },
          ],
        },
      ],
    },
  },
  // The local GraphQL server runs in Node and may share the schema and the
  // data layer's pure helpers, but not the browser app.
  {
    files: ['server/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/editor/**', '**/runtime/**', '**/app/**'],
              message: 'The server may only use src/schema and src/data.',
            },
          ],
        },
      ],
    },
  },
  // The API comes from AuthTemplate and keeps the template's stricter rules.
  {
    files: ['api/**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // Nest modules are often empty decorated classes.
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },
  {
    files: ['api/**/*.ts'],
    // Outside the app itself, only the Prisma CLI config and the e2e setup read the environment.
    ignores: [
      'api/src/config/config.module.ts',
      'api/prisma.config.ts',
      'api/test/global-setup.ts',
    ],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'process', property: 'env', message: 'Inject APP_CONFIG instead.' },
      ],
    },
  },
  {
    files: ['**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: globals.node,
    },
  },
  // Must stay last: turns off rules that conflict with Prettier formatting.
  eslintConfigPrettier,
])
