import { defineConfig, devices } from '@playwright/test';

// Local (default): starts Mongo + RAG (mock LLM) + API + Vite and tests them.
// Live: E2E_BASE_URL=https://<vercel-preview> E2E_API_URL=https://<api>/api npx playwright test
//   tests the deployed services (real Gemini, Atlas, Supabase); no local stack is started.
const LIVE = Boolean(process.env.E2E_BASE_URL);

export default defineConfig({
  testDir: './tests',
  timeout: LIVE ? 600_000 : 120_000,          // Render Free cold starts + 0.1 CPU indexing
  expect: { timeout: LIVE ? 120_000 : 20_000 },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: LIVE ? 'results-live.json' : 'results.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: LIVE ? undefined : {
    command: 'node stack/all.mjs',
    url: 'http://127.0.0.1:5173/',
    timeout: 300_000,
    reuseExistingServer: false,
    stdout: 'pipe',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 5'] } },
  ],
});
