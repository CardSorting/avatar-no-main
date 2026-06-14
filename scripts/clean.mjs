import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const generatedPaths = [
  '.cache',
  '.tmp',
];

for (const relativePath of generatedPaths) {
  const absolutePath = path.join(rootDir, relativePath);
  await fs.rm(absolutePath, { recursive: true, force: true });
  process.stdout.write(`removed ${relativePath}\n`);
}
