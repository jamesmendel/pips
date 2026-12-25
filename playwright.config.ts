import { defineConfig, devices } from '@playwright/test';

const FAKE = 'http://localhost:4174';
const REAL = 'http://localhost:4173';
const chromium = devices['Pixel 7'];
const webkit = devices['iPhone 15'];
const camera = {
  permissions: ['camera'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
};

/** Screens are tested with the scripted reader; full.spec.ts uses the real one. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'pixel', testIgnore: /full/, use: { ...chromium, ...camera, baseURL: FAKE } },
    { name: 'iphone', testIgnore: /full/, use: { ...webkit, baseURL: FAKE } },
    { name: 'pixel-full', testMatch: /full/, use: { ...chromium, baseURL: REAL } },
    { name: 'iphone-full', testMatch: /full/, use: { ...webkit, baseURL: REAL } },
  ],
  webServer: [
    {
      command: 'VITE_READER=fake npx vite build --outDir dist-fake && node e2e/serve.mjs dist-fake 4174',
      url: FAKE,
      timeout: 120_000,
    },
    {
      command: 'npx vite build && node e2e/serve.mjs dist 4173',
      url: REAL,
      timeout: 120_000,
    },
  ],
});
