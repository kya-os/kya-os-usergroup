#!/usr/bin/env node
// The npm package omits conformance/. Download the release's committed
// harness and data. Pin the manifest before using it as a download list.
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HARNESS, PIN } from './pin.mjs';
import { assertEveryPythonModulePinned, assertGeneratedSuite, inspectSuite, sha256 } from './verify-suite.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const suite = join(root, 'suite');

async function download(file, digest) {
  const url = `https://raw.githubusercontent.com/${PIN.repo}/${PIN.commit}/conformance/${file}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`GET ${file} failed: ${response.status} ${response.statusText}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (sha256(bytes) !== digest) throw new Error(`SHA-256 mismatch for ${file} at ${PIN.commit}`);
  return bytes;
}

async function main() {
  console.log(`Fetching ${PIN.repo} ${PIN.ref} (${PIN.commit})`);
  assertEveryPythonModulePinned();
  if (existsSync(suite)) assertGeneratedSuite(suite);

  // Never publish a partial suite or discard a cache on a failed download.
  const staging = mkdtempSync(join(root, '.suite-'));
  try {
    const name = 'SUITE-MANIFEST.json';
    const bytes = await download(name, HARNESS[name]);
    writeFileSync(join(staging, name), bytes);
    const vectors = JSON.parse(bytes).files.map(([file, hash]) => [`vectors/${file}`, hash]);
    const files = [...Object.entries(HARNESS).filter(([file]) => file !== name), ...vectors];
    for (let i = 0; i < files.length; i += 6) {
      const batch = files.slice(i, i + 6);
      const data = await Promise.all(batch.map(([file, hash]) => download(file, hash)));
      for (const [index, [file]] of batch.entries()) {
        const path = join(staging, file);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, data[index]);
      }
    }

    const { manifest } = inspectSuite(staging);
    manifest.fetchedAt = new Date().toISOString();
    writeFileSync(join(staging, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    if (existsSync(suite)) {
      assertGeneratedSuite(suite);
      rmSync(suite, { recursive: true });
    }
    renameSync(staging, suite);
    console.log(`Verified suite ${PIN.suiteVersion} (${PIN.package}@${PIN.packageVersion})`);
    console.log(`Core ${PIN.coreVectorCount} + Adversarial ${PIN.adversarialVectorCount} = ${PIN.vectorCount} vectors across ${manifest.categories.length} categories`);
    console.log(`coreVectorSetHash: ${PIN.coreVectorSetHash}`);
    console.log(`vectorSetHash: ${PIN.vectorSetHash}`);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`fetch-suite failed: ${error.message}`);
  process.exitCode = 1;
});
