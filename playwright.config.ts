import { defineConfig } from '@playwright/test';

// Uses the system Chrome (channel: 'chrome'); no browser download needed.
const fakeCamera = [
  '--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream',
  `--use-file-for-fake-video-capture=${process.cwd()}/tests/e2e/fixtures/green.y4m`,
];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:4173',
    channel: 'chrome',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
  },
  projects: [
    { name: 'no-camera', testIgnore: /live-camera/ },
    { name: 'live-camera', testMatch: /live-camera/, use: { launchOptions: { args: fakeCamera }, permissions: ['camera'] } },
  ],
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
});
