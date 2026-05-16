# Desktop E2E QA Suite

This repository contains external regression and architecture contract tests for:

- AuraSafe
- RadiantroofFocus
- QuantumIDE
- IntentFlow

## Layout

- `desktop-e2e-qa/`: Playwright browser and optional Electron regression tests.
- `E2E-TestSuite/`: Vitest unit and architecture contract tests.

## Setup

```bash
npm install
npm run test:e2e:install
cp .env.example .env
```

By default, the suite uses the installed Chrome channel (`PLAYWRIGHT_BROWSER_CHANNEL=chrome`) to avoid platform-specific bundled browser cache issues. You can switch to Edge with `PLAYWRIGHT_BROWSER_CHANNEL=msedge`.

Run the unit contracts:

```bash
npm run test:unit
```

Run managed Playwright. This starts each app on a dedicated local port before testing:

```bash
npm run test:e2e
```

Managed mode builds and serves static exports for AuraSafe, RadiantroofFocus, and IntentFlow to avoid file-watcher limits in long-running QA runs. Set `SKIP_MANAGED_BUILD=true` to reuse an existing `out/` folder while iterating locally.

Run one managed app suite at a time:

```bash
npm run test:e2e:managed:aurasafe
npm run test:e2e:managed:radiantroof
npm run test:e2e:managed:intentflow
npm run test:e2e:managed:quantumide
```

Use external URL mode when apps are already running elsewhere:

```bash
npm run test:e2e:external
```

Electron launch tests are opt-in. Set `RUN_ELECTRON_E2E=true` after confirming each app can be launched safely from its project root.
