import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

/**
 * Layer boundaries — see docs/architecture/SYSTEM_ARCHITECTURE.md §2.
 * Each entry: the listed files may not import the listed patterns. Later entries replace earlier ones
 * for matching files, so every entry repeats the `base` restrictions.
 */
const base = [
  {
    group: ['**/tests/**', '@/../tests/**'],
    message: 'Production code must never import test fixtures.',
  },
  {
    group: ['../*', '../**'],
    message: 'Use the @/ alias for cross-folder imports so layer rules apply.',
  },
];
const boundary = (files, patterns, message) => ({
  files,
  rules: {
    'no-restricted-imports': ['error', { patterns: [...base, { group: patterns, message }] }],
  },
});

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.claude/**',
    '.next/**',
    'out/**',
    'build/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    'db/migrations/**',
    'next-env.d.ts',
  ]),
  // Applies to every src file; the more specific layer rules below replace it (and repeat the test ban).
  { files: ['src/**'], rules: { 'no-restricted-imports': ['error', { patterns: base }] } },
  boundary(
    ['src/contracts/**'],
    [
      '@/server/*',
      '@/server/**',
      '@/domain/*',
      '@/domain/**',
      '@/components/**',
      '@/client/**',
      '@/app/**',
    ],
    'src/contracts is isomorphic and must not import application code.',
  ),
  boundary(
    ['src/domain/**'],
    [
      '@/server/*',
      '@/server/**',
      '@/components/**',
      '@/client/**',
      '@/app/**',
      'drizzle-orm',
      'drizzle-orm/*',
      'pg',
      'next',
      'next/*',
      'react',
    ],
    'src/domain is pure business logic: no I/O, framework or UI imports.',
  ),
  boundary(
    ['src/components/**', 'src/client/**'],
    [
      '@/server/*',
      '@/server/**',
      '@/domain/*',
      '@/domain/**',
      'drizzle-orm',
      'drizzle-orm/*',
      'pg',
      '@/mocks/*',
      '@/mocks/**',
      '@/data-access/server',
    ],
    'UI code must not import server, domain or mock code; use src/contracts and src/data-access/client.',
  ),
  boundary(
    ['src/app/**'],
    [
      '@/mocks/*',
      '@/mocks/**',
      '@/server/repositories/*',
      '@/server/repositories/**',
      '@/server/db/*',
      '@/server/db/**',
    ],
    'Screens read through src/data-access, never mock data or the database directly.',
  ),
  boundary(
    ['src/app/api/**'],
    ['@/server/repositories/*', '@/server/repositories/**', '@/server/db/*', '@/server/db/**'],
    'API handlers call application services, never repositories or the database.',
  ),
  boundary(
    ['src/app/**/page.tsx', 'src/app/**/layout.tsx'],
    [
      '@/server/repositories/*',
      '@/server/repositories/**',
      '@/server/db/*',
      '@/server/db/**',
      '@/mocks/*',
      '@/mocks/**',
    ],
    'Pages read through application services with an AuthContext, never repositories.',
  ),
]);
