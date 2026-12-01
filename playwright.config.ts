import { defineConfig, devices } from '@playwright/test';

// End-to-end journeys against the local stack (supabase start, supabase functions serve
// with AI_FAKE=1) and the Vite dev server. One worker: the tests share one database.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173/familyhub/',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://localhost:5173/familyhub/',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
