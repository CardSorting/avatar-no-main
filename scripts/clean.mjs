import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const generatedPaths = [
  '.next',
  '.turbo',
  '.cache',
  '.tmp',
  'coverage',
  'test-results',
  'playwright-report',
  'blob-report',
  'backend/_build',
  'backend/.elixir_ls',
  'backend/erl_crash.dump',
];

for (const relativePath of generatedPaths) {
  const absolutePath = path.join(rootDir, relativePath);
  await fs.rm(absolutePath, { recursive: true, force: true });
  process.stdout.write(`removed ${relativePath}\n`);
}
