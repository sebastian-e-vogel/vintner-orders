import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const methods = '/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/';
const message =
  'Export route handlers as `export const GET = withSession(async (request) => { ... })` (lib/withSession). A public route needs an eslint-disable with a reason and a proxy.ts matcher exclusion. See ADR 0006.';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
  ]),
  {
    files: ['src/app/**/route.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `ExportNamedDeclaration > FunctionDeclaration[id.name=${methods}]`,
          message,
        },
        {
          selector: `ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[id.name=${methods}]:not([init.type="CallExpression"][init.callee.name="withSession"])`,
          message,
        },
        {
          selector: `ExportNamedDeclaration > ExportSpecifier[exported.name=${methods}]`,
          message,
        },
      ],
    },
  },
]);

export default eslintConfig;
