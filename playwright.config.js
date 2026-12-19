// Pruebas "como usuaria" de Centro Cuídate con una Firebase falsa (tests/e2e/fake).
const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results/artefactos',
  use: {
    baseURL: 'https://cc.test/',
    serviceWorkers: 'block',
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    trace: 'off',
  },
  projects: [
    { name: 'movil', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
  ],
});
