import js from '@eslint/js'
import eslintConfigPrettier from 'eslint-config-prettier/flat'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist', 'coverage']),
  {
    files: ['**/*.{ts,tsx}'],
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
              group: ['**/editor/**', '**/app/**'],
              message: 'The runtime and data layer must not import the editor or the app shell.',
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
              group: ['**/app/**'],
              message:
                'The editor must not import the app shell; the shell passes in what it needs.',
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
