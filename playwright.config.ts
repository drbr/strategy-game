import { defineConfig } from '@playwright/test';

const PORT = 4174;

/**
 * Browser tests, which run against a production build. They use Playwright's own browser, which has to
 * be downloaded once: `npx playwright install chromium --only-shell`
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Some of the tests measure animations, which get less accurate if the computer is overloaded
  workers: 4,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 900, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
  },
});
