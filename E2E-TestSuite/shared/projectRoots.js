import path from 'node:path';

const reposRoot = '/Users/abditeramu/Documents/repos';

export const projectRoots = Object.freeze({
  aurasafe: process.env.AURASAFE_ROOT || path.join(reposRoot, 'aurasafe-repo', 'AuraSafe'),
  radiantroof: process.env.RADIANTROOF_ROOT || path.join(reposRoot, 'radiantroof-desktop-repo', 'radiantroof-desktop'),
  intentflow: process.env.INTENTFLOW_ROOT || path.join(reposRoot, 'InnerProsperity', 'IntentFlow'),
  quantumide: process.env.QUANTUMIDE_ROOT || path.join(reposRoot, 'StillnessCompiler', 'quantumide'),
});
