import { defineConfig, devices } from '@playwright/test';

// E2E runs against its own ports and a fresh database so it never touches dev data.
const API_PORT = 3100;
const CLIENT_PORT = 5180;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${CLIENT_PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 5'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: 'node server/scripts/e2e-server.js',
      url: `http://localhost:${API_PORT}/api/health`,
      env: {
        PORT: String(API_PORT),
        DB_FILE: 'server/data/e2e.sqlite',
        JWT_SECRET: 'e2e-secret',
        SEED_COORDINATOR_EMAIL: 'shahana@example.org',
        SEED_COORDINATOR_PASSWORD: 'monsoon123',
      },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npm run dev -w client',
      url: `http://localhost:${CLIENT_PORT}`,
      env: { CLIENT_PORT: String(CLIENT_PORT), API_TARGET: `http://localhost:${API_PORT}` },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
