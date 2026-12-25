import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'artifacts/test-results',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5188', viewport: { width: 1280, height: 800 }, trace: 'off',
    // The browser of the tests computes on the processor and gets the drawn picture; with AW_GPU=1 the same tests see the lit one.
    launchOptions: process.env.AW_GPU ? { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } : {} },
  webServer: { command: 'npm run dev', url: 'http://localhost:5188', reuseExistingServer: true },
});