// Clear previous outputs before typechecking or executing the fetched code.
// Even a failed build or an invalid tier must leave nothing to submit.
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifySuite } from './verify-suite.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const file of ['report.json', 'claim.json']) rmSync(join(root, file), { force: true });
try {
  verifySuite(root);
} catch (error) {
  console.error(`Suite verification failed: ${error.message}\nRun npm run fetch-suite first.`);
  process.exitCode = 2;
}
