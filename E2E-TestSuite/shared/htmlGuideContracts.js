import { expect } from 'vitest';
import { countOccurrences, fileSize, readText } from './fsContracts.js';

export function expectPremiumGuide(root, relativePath, appName) {
  const html = readText(root, relativePath);

  expect(fileSize(root, relativePath)).toBeGreaterThan(15_000);
  expect(html).toContain('<!doctype html>');
  expect(html).toContain(`${appName}`);
  expect(html).toContain('Command K');
  expect(html).toContain('Export PDF');
  expect(html).toContain('Interactive workflow');
  expect(html).toContain('class="progress"');
  expect(html).toContain('class="palette"');
  expect(html).toContain('class="sidebar"');
  expect(html).toContain('class="hero reveal');
  expect(html).toContain('@media(prefers-reduced-motion:reduce)');
  expect(html).toContain('linear-gradient');
  expect(html).toContain('backdrop-filter');
  expect(html).toContain('navigator.clipboard.writeText');
  expect(countOccurrences(html, /id="cmd"/g)).toBe(1);
}

export function expectGuideHasSections(root, relativePath, sectionIds) {
  const html = readText(root, relativePath);

  for (const sectionId of sectionIds) {
    expect(html, `Expected guide to contain #${sectionId}`).toContain(`id="${sectionId}"`);
  }
}
