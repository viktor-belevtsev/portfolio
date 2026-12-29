import { defineConfig } from '@playwright/test';

const dev = process.env.TEST_DEV === '1';
const port = dev ? 3101 : 3100;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: true,
  workers: 2,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: {
    command: `pnpm ${dev ? 'dev' : 'start'} --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
