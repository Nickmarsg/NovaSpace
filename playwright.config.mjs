import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.mjs",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: "list",
  timeout: 30_000,
  expect: { timeout: 8_000 },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:4323",
    headless: true,
    serviceWorkers: "block",
    trace: "retain-on-failure"
  },
  webServer: {
    command: "npm.cmd run dev:test",
    url: "http://127.0.0.1:4323/booking/",
    reuseExistingServer: true,
    timeout: 120_000
  }
});
