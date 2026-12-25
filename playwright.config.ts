import { defineConfig, devices } from '@playwright/test';

const FAKE = 'http://localhost:4174';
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
  ],
  webServer: [
    {
      command: 'VITE_READER=fake npx vite build --outDir dist-fake && npx vite preview --outDir dist-fake --port 4174 --strictPort',
      url: FAKE,
      timeout: 120_000,
    },
  ],
});
