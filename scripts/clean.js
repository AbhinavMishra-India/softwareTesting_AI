import { rm } from 'node:fs/promises';

const generatedPaths = [
  'playwright-report',
  'blob-report',
  'test-results',
  'reports',
];

await Promise.all(
  generatedPaths.map((path) =>
    rm(path, { recursive: true, force: true }),
  ),
);

console.log('Generated reports and test artifacts removed.');
