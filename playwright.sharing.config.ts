import { defineConfig } from '@playwright/test';
import catalogConfig from './playwright.config';

export default defineConfig({
  testDir: './tests/sharing',
  projects: catalogConfig.projects,
  timeout: 60_000,
});
