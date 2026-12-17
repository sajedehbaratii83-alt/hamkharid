import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (real browser). Prerequisites:
 *   1. A database with migrations applied:   npm run db:migrate
 *   2. Demo data:                            npm run db:seed:dev && npm run db:seed:demo
 *   3. .env.local with ENABLE_MOCK_SMS=true  (the login dev box shows the code)
 *   4. First time only:                      npx playwright install chromium
 * Then:                                      npm run test:e2e
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    locale: "fa-IR",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", url: "http://localhost:3000", reuseExistingServer: true, timeout: 120_000 },
});
