import fs from 'node:fs';
import path from 'node:path';

export function fileExists(root, relativePath) {
  return fs.existsSync(path.join(root, relativePath));
}

export function directoryExists(root, relativePath) {
  const absolutePath = path.join(root, relativePath);
  return fs.existsSync(absolutePath) && fs.statSync(absolutePath).isDirectory();
}

export function readText(root, relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

export function readJson(root, relativePath) {
  return JSON.parse(readText(root, relativePath));
}

export function listFiles(root, relativePath) {
  return fs.readdirSync(path.join(root, relativePath)).sort();
}

export function fileSize(root, relativePath) {
  return fs.statSync(path.join(root, relativePath)).size;
}

export function countOccurrences(text, pattern) {
  const matcher = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'g');
  return [...text.matchAll(matcher)].length;
}

export function expectFiles(root, relativePaths) {
  for (const relativePath of relativePaths) {
    if (!fileExists(root, relativePath)) {
      throw new Error(`Expected file to exist: ${path.join(root, relativePath)}`);
    }
  }
}

export function expectDirectories(root, relativePaths) {
  for (const relativePath of relativePaths) {
    if (!directoryExists(root, relativePath)) {
      throw new Error(`Expected directory to exist: ${path.join(root, relativePath)}`);
    }
  }
}
