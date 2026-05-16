import dotenv from 'dotenv';

dotenv.config({ path: new URL('../../.env', import.meta.url).pathname });

export const reposRoot = '/Users/abditeramu/Documents/repos';

export const appRoots = Object.freeze({
  aurasafe: process.env.AURASAFE_ROOT || `${reposRoot}/aurasafe-repo/AuraSafe`,
  radiantroof: process.env.RADIANTROOF_ROOT || `${reposRoot}/radiantroof-desktop-repo/radiantroof-desktop`,
  intentflow: process.env.INTENTFLOW_ROOT || `${reposRoot}/InnerProsperity/IntentFlow`,
  quantumide: process.env.QUANTUMIDE_ROOT || `${reposRoot}/StillnessCompiler/quantumide`,
});

export const managedPorts = Object.freeze({
  aurasafe: Number(process.env.AURASAFE_MANAGED_PORT || 3101),
  radiantroofClient: Number(process.env.RADIANTROOF_MANAGED_PORT || 3102),
  radiantroofServer: Number(process.env.RADIANTROOF_API_PORT || 5001),
  intentflow: Number(process.env.INTENTFLOW_MANAGED_PORT || 3103),
  quantumide: Number(process.env.QUANTUMIDE_MANAGED_PORT || 5199),
});

export const browserChannel = process.env.PLAYWRIGHT_BROWSER_CHANNEL || 'chrome';

export function basePlaywrightOptions() {
  return {
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 2 : undefined,
    timeout: 45_000,
    expect: {
      timeout: 10_000,
    },
    use: {
      actionTimeout: 15_000,
      navigationTimeout: 30_000,
      screenshot: 'only-on-failure',
      trace: 'retain-on-failure',
      video: 'retain-on-failure',
    },
  };
}
