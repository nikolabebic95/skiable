import { defineConfig, devices } from '@playwright/test';

// End-to-end checks against the production build (service worker included), on an Android Chrome
// viewport (Chromium, Pixel 7) and an iPhone Safari viewport (WebKit, iPhone 14); links and search on a desktop too.
// Needs local map data first: `npm start` (or `npm start -- --fixtures`) once.
const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'retain-on-failure',
    serviceWorkers: 'allow',
  },
  projects: [
    { name: 'android-pixel7', use: { ...devices['Pixel 7'] } },
    { name: 'iphone14-safari', use: { ...devices['iPhone 14'] } },
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] }, testMatch: ['links.spec.ts', 'search.spec.ts'] },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    // Never reuse: a leftover preview would serve an old dist/ and the run would test a stale build.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
