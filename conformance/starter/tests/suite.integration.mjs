// Run after npm run fetch-suite. Mutate only disposable copies of the cache.
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { assertGeneratedSuite, inspectSuite, verifySuite } from '../scripts/verify-suite.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
function copy(t) {
  const temp = mkdtempSync(join(tmpdir(), 'kya-suite-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const dir = join(temp, 'suite');
  cpSync(join(root, 'suite'), dir, { recursive: true });
  return { temp, dir };
}

test('the selected inventories partition the full suite and exclude reference overlays', () => {
  const { vectors, coreIds } = verifySuite(root);
  assert.equal(vectors.length, 667);
  assert.equal(new Set(vectors.map((v) => v.id)).size, 667);
  assert.equal(coreIds.size, 86);
  assert.equal(vectors.filter((v) => v.tier === 'adversarial').length, 581);
  for (const v of vectors) assert.equal(v.tier === 'core', coreIds.has(v.id));
});

test('tampering with the generated metadata cannot change the trusted Core hash', (t) => {
  const { temp, dir } = copy(t);
  const path = join(dir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path));
  manifest.coreVectorSetHash = manifest.vectorSetHash;
  writeFileSync(path, JSON.stringify(manifest));
  assert.throws(() => verifySuite(temp), /differs from the verified pin/);
});

test('membership, executable code and vector bytes are all pinned', (t) => {
  const { dir } = copy(t);
  for (const file of ['core-tier.json', 'runner.ts', 'verify.py', 'reference/workload-identity.json', 'vectors/did-key-resolution.json']) {
    const path = join(dir, file);
    const clean = readFileSync(path);
    appendFileSync(path, '\n');
    assert.throws(() => inspectSuite(dir), /mismatch/);
    assert.throws(() => assertGeneratedSuite(dir), /modified file/);
    writeFileSync(path, clean);
  }
});

test('an unrelated local file blocks refresh instead of being removed', (t) => {
  const { dir } = copy(t);
  writeFileSync(join(dir, 'notes.txt'), 'keep');
  assert.throws(() => assertGeneratedSuite(dir), /notes.txt/);
});
