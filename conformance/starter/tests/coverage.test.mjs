import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CLAIM_TYPE, isPublicHttpsUrl, repositoryUrl, validateCoverage } from '../scripts/coverage.mjs';
import { HARNESS, PIN } from '../scripts/pin.mjs';
import { assertEveryPythonModulePinned } from '../scripts/verify-suite.mjs';

test('the Python inventory binds the complete set of modules to the release commit', () => {
  const files = Object.keys(HARNESS);
  assertEveryPythonModulePinned();
  assertEveryPythonModulePinned([...files.reverse(), 'notes.txt']);
  for (const changed of [[], [...files, 'new.py'], files.filter((name) => name !== 'verify.py')]) {
    assert.throws(() => assertEveryPythonModulePinned(changed), /Python inventory mismatch/);
  }
  assert.throws(() => assertEveryPythonModulePinned(files, PIN.commit.slice(1)), /Python inventory mismatch/);
});

test('a failed raw download preserves the cache and needs no directory API', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'starter-fetch-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  cpSync(new URL('../scripts/', import.meta.url), join(dir, 'scripts'), { recursive: true });
  mkdirSync(join(dir, 'suite'));
  const path = join(dir, 'suite', 'manifest.json');
  const previous = JSON.stringify({ ...PIN, harness: [], files: [] });
  writeFileSync(path, previous);
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
    globalThis.fetch = async (url) => {
      console.log(url);
      return new Response(null, { status: 503 });
    };
    await import('./scripts/fetch-suite.mjs');
  `], { cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_TOKEN: '' } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /GET SUITE-MANIFEST\.json failed: 503/);
  assert.doesNotMatch(result.stdout, /api\.github\.com/);
  assert.ok(result.stdout.includes(`https://raw.githubusercontent.com/${PIN.repo}/${PIN.commit}/conformance/`));
  assert.equal(readFileSync(path, 'utf8'), previous);
});

// Two tiers share a category. Checking category names alone cannot prove it ran.
const vectors = [
  ['core', 'key', 'good', 'pass'],
  ['core', 'key', 'bad', 'fail'],
  ['core', 'card', 'good', 'pass'],
  ['adversarial', 'card', 'bad', 'fail'],
  ['adversarial', 'workload', 'good', 'pass'],
].map(([tier, category, name, expected]) => ({
  tier, category, id: category + '/' + name, description: name, expected,
}));
const catalog = {
  packageVersion: '1.29.0', suiteVersion: '1.18.0', vectors,
  coreVectorCount: 3, adversarialVectorCount: 2, vectorCount: 5,
  vectorSetHash: 'sha256:' + 'a'.repeat(64),
  coreVectorSetHash: 'sha256:' + 'b'.repeat(64),
};

function report(tier = 'core', { omit = [], skip = [] } = {}) {
  const results = vectors
    .filter((v) => (tier === 'all' || tier === v.tier) && !omit.includes(v.id))
    .map(({ id, category, description, expected }) => ({
      id, category, description, expected,
      actual: skip.includes(id) ? 'skipped' : expected,
      ok: !skip.includes(id),
    }));
  return {
    adapter: 'test', tier, total: results.length, passed: results.length - skip.length,
    failed: 0, skipped: skip.length, allMatched: true, results,
  };
}

test('full refers to the selected tier and binds its exact hash and size', () => {
  assert.equal(CLAIM_TYPE, 'kya-os-conformance-claim@v2');
  const { vectorSetHash, coreVectorSetHash } = catalog;
  const common = { package: '@kya-os/mcp', packageVersion: '1.29.0', suiteVersion: '1.18.0' };
  for (const [tier, categories, pin] of [
    ['core', ['card', 'key'], { vectorSetHash: coreVectorSetHash, vectorCount: 3 }],
    ['adversarial', ['card', 'workload'], { vectorSetHash, coreVectorSetHash, vectorCount: 2 }],
    ['all', ['card', 'key', 'workload'], { vectorSetHash, vectorCount: 5 }],
  ]) {
    const run = report(tier);
    run.results.reverse();
    assert.deepEqual(validateCoverage(run, catalog), {
      tier, scope: 'full', categories, suite: { ...common, ...pin },
    });
  }
});

test('unannotated reports can match Core or the complete current suite', () => {
  for (const tier of ['core', 'all']) {
    const run = report(tier);
    delete run.tier;
    delete run.skipped;
    assert.equal(validateCoverage(run, catalog).tier, tier);
  }
  const run = report('adversarial');
  delete run.tier;
  assert.throws(() => validateCoverage(run, catalog), /unknown vector/);
  assert.equal(validateCoverage(run, catalog, { tier: 'adversarial' }).tier, 'adversarial');
});

test('unrun categories yield subsets and skipped rows never count as passes', () => {
  const skipped = report('all', { skip: ['workload/good'] });
  const omitted = report('all', { omit: ['workload/good'] });
  const coverage = validateCoverage(skipped, catalog);
  assert.deepEqual(coverage, validateCoverage(omitted, catalog, { scope: 'subset' }));
  assert.equal(coverage.scope, 'subset');
  assert.deepEqual(coverage.categories, ['card', 'key']);
  for (const run of [skipped, omitted]) {
    assert.throws(() => validateCoverage(run, catalog, { scope: 'full' }), /scope/);
  }
  assert.throws(() => validateCoverage({ ...skipped, skipped: 0 }, catalog), /totals/);
  skipped.results.at(-1).ok = true;
  assert.throws(() => validateCoverage(skipped, catalog), /cannot pass/);
  assert.throws(() => validateCoverage(report('core', { skip: ['key/good', 'key/bad', 'card/good'] }), catalog), /no category/);
});

test('a single missing ID inside a category prevents even a subset claim', () => {
  for (const mode of ['omit', 'skip']) {
    const run = report('all', { [mode]: ['card/bad'] });
    assert.throws(() => validateCoverage(run, catalog, { scope: 'subset' }), /incomplete category card/);
    assert.throws(() => validateCoverage(run, catalog, { scope: 'full' }), /incomplete category card/);
  }
});

test('refuse a mixed tier, a foreign or repeated ID, and any changed expectation', () => {
  assert.throws(() => validateCoverage(report(), catalog, { tier: 'all' }), /disagrees/);
  assert.throws(() => validateCoverage({ ...report(), tier: 'other' }, catalog), /tier must/);
  assert.throws(() => validateCoverage({ ...report('all'), tier: 'core' }, catalog), /unknown vector/);
  for (const patch of [
    { id: 'invented' }, { id: 'key/good' }, { category: 'card' }, { description: 'new' },
    { actual: 'pass', expected: 'pass', ok: true }, { actual: 'pass' }, { actual: 'error' },
    { ok: false }, { ok: 1 }, { detail: [] },
  ]) {
    const run = report();
    Object.assign(run.results[1], patch);
    assert.throws(() => validateCoverage(run, catalog), JSON.stringify(patch));
  }
});

test('a matching decision with an expectedReport mismatch fails the claim', () => {
  const run = report();
  Object.assign(run.results.at(-1), { ok: false, detail: 'another report of the Card' });
  assert.throws(() => validateCoverage(run, catalog), /required report/);
});

test('recompute totals and refuse malformed reports', () => {
  for (const patch of [
    { adapter: ' ' }, { results: [] }, { results: [null] }, { total: 2 }, { passed: 1 },
    { failed: 1 }, { skipped: null }, { skipped: 1 }, { allMatched: false },
  ]) {
    assert.throws(() => validateCoverage({ ...report(), ...patch }, catalog), JSON.stringify(patch));
  }
});

test('only public HTTPS metadata is published and SSH remotes become HTTPS', () => {
  assert.equal(isPublicHttpsUrl('https://example.org'), true);
  for (const value of [
    'did:web:example.org', 'https://name:secret@example.org/repo', 'https://token@example.org/test',
    'http://example.org', 'https://example.org/with space', 'https://example.org/test?private',
    'https://example.org/test#private', 'https://:443', 'https:///example.org', undefined,
  ]) {
    assert.equal(isPublicHttpsUrl(value), false);
    assert.equal(repositoryUrl(value), undefined);
  }
  assert.equal(repositoryUrl('https://git.example.com/a/b.git'), 'https://git.example.com/a/b.git');
  for (const origin of [
    'git@github.com:org/project.git',
    'ssh://git@github.com/org/project.git',
    'git+https://github.com/org/project.git',
    'https://github.com/org/project/',
  ]) assert.equal(repositoryUrl(origin), 'https://github.com/org/project');
  assert.equal(repositoryUrl('git@internal.example:org/project.git'), undefined);
});

test('failed claim attempts clear stale default output and protect explicit input and output files', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'starter-claim-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  cpSync(new URL('../scripts/', import.meta.url), join(dir, 'scripts'), { recursive: true });
  const output = join(dir, 'claim.json');
  const fail = (...args) => {
    const result = spawnSync(process.execPath, ['scripts/make-claim.mjs', ...args], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, CLAIM_SUBJECT: '' },
    });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /refusing to emit a claim/);
  };

  for (const args of [[], ['--unknown'], ['--subject', 'did:web:test']]) {
    writeFileSync(output, 'old');
    fail(...args);
    assert.equal(existsSync(output), false);
  }
  writeFileSync(output, 'report');
  fail('--report', 'claim.json');
  assert.equal(readFileSync(output, 'utf8'), 'report');
  writeFileSync(join(dir, 'custom.json'), 'old submission');
  fail('--out', 'custom.json');
  assert.equal(readFileSync(join(dir, 'custom.json'), 'utf8'), 'old submission');
  assert.equal(readFileSync(output, 'utf8'), 'report');
});
