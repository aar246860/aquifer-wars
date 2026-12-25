import { defineConfig } from '@playwright/test';

const HOME = `http://localhost:${process.env.AW_PORT ?? 5188}`;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'artifacts/test-results',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: HOME, viewport: { width: 1280, height: 800 }, trace: 'off',
    // The browser of the tests computes on the processor and gets the drawn picture; with AW_GPU=1 the same tests see the lit one.
    launchOptions: process.env.AW_GPU ? { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } : {} },
  webServer: { command: 'npm run dev', url: HOME, reuseExistingServer: true },
});