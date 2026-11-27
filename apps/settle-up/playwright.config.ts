import { defineConfig, devices } from '@playwright/test';

const PORT = 5287;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://[::1]:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npx vite --mode demo --host ::1 --port ${PORT} --strictPort`,
    url: `http://[::1]:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
    env: { VITE_X10_LATENCY: '0' },
  },
});
