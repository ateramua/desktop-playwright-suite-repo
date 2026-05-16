# Vitest Unit and Architecture Contract Suite

This suite uses Vitest to verify application structure, package scripts, critical runtime files, packaging paths, and extension architecture contracts.

Premium framework documentation lives in `docs/index.html`, with per-application guides under `docs/apps/`.

The tests are intentionally external to the application source trees. They avoid importing app code that could open databases, start Electron, or require browser globals. Instead they validate stable contracts that protect each app from accidental regressions during refactors and cleanup.

Run:

```bash
npm run test:unit
```
