import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { API_PORT, WEB_PORT } from './e2e/ports';
import { authFile } from './e2e/users';

// The API webServer and the specs both need SEED_USER_PASSWORD, which lives in the root .env.
const rootEnv = resolve(__dirname, '../../.env');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
if (!process.env.SEED_USER_PASSWORD) {
  throw new Error(
    'SEED_USER_PASSWORD is not set. Copy .env.example to .env at the repo root (the seeds and the e2e sign-in need it).',
  );
}

export default defineConfig({
  testDir: './e2e',
  // One shared database and one global policy, so specs run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    // Signs in once per role and saves the cookies for the specs.
    { name: 'setup', testMatch: 'auth.setup.ts' },
    {
      name: 'chromium',
      dependencies: ['setup'],
      testIgnore: 'auth.setup.ts',
      use: { ...devices['Desktop Chrome'], storageState: authFile('rep') },
    },
  ],
  webServer: [
    {
      // A throwaway Postgres, then build, migrate, seed and start the API (see e2e/api-server.ts).
      command: 'node apps/web/e2e/api-server.ts',
      cwd: '../..',
      url: `http://localhost:${API_PORT}/health`,
      env: { PORT: String(API_PORT) },
      // SIGTERM lets the script stop its Postgres container.
      gracefulShutdown: { signal: 'SIGTERM', timeout: 30_000 },
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `pnpm build && pnpm exec next start -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      env: { API_URL: `http://localhost:${API_PORT}` },
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
