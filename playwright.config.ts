import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  // Artefacts stay out of the project root, where the dev server watches.
  outputDir: 'node_modules/.cache/playwright',
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4322',
    channel: 'chromium',
    launchOptions: { args: ['--use-angle=metal', '--enable-gpu'] },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } },
  ],
  // Uses the preview already running, or builds and serves one.
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4322', reuseExistingServer: true, timeout: 180_000 },
});
