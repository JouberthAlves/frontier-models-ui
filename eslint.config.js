import { readdirSync } from 'node:fs';
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// Windows and macOS do not tell capitals apart: of two such files an import finds the wrong one.
const names = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(name => /\.\w+$/.test(name)).map(name => name.replace(/\.\w+$/, ''));
const twins = names.filter(name => names.some(other => other !== name && other.toLowerCase() === name.toLowerCase()));
if (twins.length) throw new Error(`Names that differ only in capitals: ${twins.join(', ')}`);

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser
    },
    plugins: {
      'react-hooks': reactHooks
    },
    rules: {
      ...reactHooks.configs.recommended.rules
    }
  },
  {
    files: ['scripts/**/*.{js,mjs}', 'eslint.config.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.node
    }
  },
  {
    // Parts of these run inside a browser: the pages of the projects, and of this site.
    files: ['scripts/shots/**/*.mjs', 'scripts/audit/*', 'scripts/lib/{planet,still}*.mjs', 'scripts/planet-maps.mjs', 'scripts/still.mjs', 'scripts/og.mjs'],
    languageOptions: { globals: globals.browser }
  }
);
