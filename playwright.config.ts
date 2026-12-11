import { defineConfig, devices } from '@playwright/test';

const port = 4361;
const localUrl = `http://127.0.0.1:${port}`;
const baseURL = process.env.E2E_BASE_URL ?? localUrl;

export default defineConfig({
  testDir: './tests',
  testIgnore: '**/sharing/**',
  fullyParallel: true,
  // Office lifecycle tests share the server's two-job limit. LibreOffice also needs substantial browser memory.
  workers: 1,
  use: { baseURL },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: `NODE_ENV=test npm run dev -- --ignore-lock --host 127.0.0.1 --port ${port}`,
    port,
  },
});
