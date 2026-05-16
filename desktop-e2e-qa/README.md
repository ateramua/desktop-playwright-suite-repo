# Playwright Regression Suite

The Playwright suite is organized by application under `apps/<application>/tests`.

Premium framework documentation lives in `docs/index.html`, with per-application guides under `docs/apps/`.

Each application gets:

- smoke coverage for shell rendering and navigation safety
- console/page-error monitoring
- optional Electron launch coverage through shared utilities
- CI-ready HTML and JUnit reports

## Managed Mode

`npm run test:e2e` runs the managed suite. Each app has its own Playwright config and local port so the apps do not conflict:

- AuraSafe: `desktop-e2e-qa/playwright.aurasafe.config.js`
- RadiantroofFocus: `desktop-e2e-qa/playwright.radiantroof.config.js`
- IntentFlow: `desktop-e2e-qa/playwright.intentflow.config.js`
- QuantumIDE: `desktop-e2e-qa/playwright.quantumide.config.js`

AuraSafe, RadiantroofFocus, and IntentFlow are built and served from their static export folders in managed mode. This avoids Next.js file watcher limits and more closely matches packaged desktop runtime behavior. Use `SKIP_MANAGED_BUILD=true` to reuse existing static export output during local test authoring.

## External URL Mode

`npm run test:e2e:external` uses `desktop-e2e-qa/playwright.config.js` and skips web flows when app URLs are not configured. This is useful when apps are already running in another terminal or environment.
