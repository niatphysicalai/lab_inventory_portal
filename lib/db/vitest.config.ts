import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const alias = {
  '@/data-access/client': fileURLToPath(new URL('../../artifacts/lab-portal/src/data-access/client.ts', import.meta.url)),
  '@': fileURLToPath(new URL('./src', import.meta.url)),
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unit',
          environment: 'node',
          include: [
            'tests/unit/**/*.test.ts',
            'tests/integration/**/*.test.ts',
            'tests/security/**/*.test.ts',
          ],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'db',
          environment: 'node',
          include: ['tests/db/**/*.test.ts'],
          // These suites share one real database (and migrate it): run the files one at a time.
          fileParallelism: false,
        },
      },
    ],
    passWithNoTests: true,
    // Most test files start their own in-process PostgreSQL (PGlite). Running one per core at once on a
    // 16-core machine starves the cold starts; six at a time keeps the suite reliable and still parallel.
    maxWorkers: 6,
  },
});
