// Rebuild the manifest from disk at fetch time and before a run or a claim.
// Neither the generated manifest nor a submitted report is a trust anchor.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HARNESS, PIN } from './pin.mjs';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// verify.py imports sibling modules. A pin update must cover all of them.
export function assertEveryPythonModulePinned(listing) {
  // The Contents API caps a directory response at 1,000 entries.
  assert.ok(Array.isArray(listing) && listing.length < 1000, 'Invalid or truncated conformance listing');
  const modules = [];
  for (const item of listing) {
    assert.ok(typeof item?.name === 'string' && typeof item.type === 'string', 'Invalid conformance entry');
    if (item.type === 'file' && item.name.endsWith('.py')) modules.push(item.name);
  }
  const missing = modules.filter((name) => !Object.hasOwn(HARNESS, name));
  assert.ok(!missing.length, `Unpinned Python modules at ${PIN.commit}: ${missing.join(', ')}`);
  assert.deepEqual(modules.sort(), Object.keys(HARNESS).filter((name) => name.endsWith('.py')).sort());
}

// Match the pinned DIF suite-hash.mjs recipe for committed JSON values.
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const members = Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`);
  return `{${members.join(',')}}`;
}

// Sorted pairs of strings have no object keys. JSON.stringify is canonical here.
const hashPairs = (pairs) => `sha256:${sha256(JSON.stringify(pairs))}`;

// Recognize the starter's previous suite layout too. Never remove user
// additions or edits on refresh, or compile extra files from a local cache.
export function assertGeneratedSuite(dir) {
  if (!lstatSync(dir).isDirectory()) throw new Error('suite must be a directory');
  const path = join(dir, 'manifest.json');
  if (!lstatSync(path).isFile()) throw new Error('Expected a generated suite/manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(manifest.repo, PIN.repo);
  assert.equal(manifest.package, PIN.package);
  const known = new Map(manifest.harness);
  for (const [name, digest] of manifest.files) known.set(`vectors/${name}`, digest);
  function check(prefix) {
    for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
      const name = prefix + entry.name;
      if (name === 'manifest.json') continue;
      if (entry.isDirectory() && ['vectors', 'reference', '__pycache__'].includes(name)) {
        check(name + '/');
        continue;
      }
      if (entry.isFile() && /^__pycache__\/[\w.-]+\.pyc$/.test(name)) continue;
      if (!entry.isFile() || !known.has(name) || sha256(readFileSync(join(dir, name))) !== known.get(name)) {
        throw new Error(`Unexpected or modified file suite/${name}. Move your changes outside suite/ before refreshing.`);
      }
    }
  }
  check('');
}

export function inspectSuite(dir) {
  const read = (file) => readFileSync(join(dir, file));
  const harness = Object.keys(HARNESS).sort().map((file) => {
    const hash = sha256(read(file));
    assert.equal(hash, HARNESS[file], `Harness digest mismatch for ${file}`);
    return [file, hash];
  });
  const published = JSON.parse(read('SUITE-MANIFEST.json'));
  const core = JSON.parse(read('core-tier.json'));
  assert.deepEqual(published.pinnedAt, { package: PIN.package, packageVersion: PIN.packageVersion });
  for (const key of ['suiteVersion', 'vectorSetHash', 'coreVectorSetHash', 'vectorCount', 'coreVectorCount', 'adversarialVectorCount']) {
    assert.equal(published[key], PIN[key], `DIF manifest disagrees with pin on ${key}`);
  }
  assert.equal(published.fullVectorSetHash, PIN.vectorSetHash);
  assert.equal(core.suiteVersion, PIN.suiteVersion);
  assert.equal(core.tier, 'core');
  const coreIds = new Set(core.vectorIds);
  assert.deepEqual(core.vectorIds, [...coreIds].sort(), 'Core IDs must be unique and sorted');
  assert.equal(coreIds.size, PIN.coreVectorCount);

  const vectors = [];
  const byId = new Map();
  const categories = new Set();
  const names = readdirSync(join(dir, 'vectors')).filter((file) => file.endsWith('.json')).sort();
  const files = names.map((name) => {
    const bytes = read(join('vectors', name));
    const parsed = JSON.parse(bytes);
    assert.equal(parsed.version, PIN.suiteVersion, `Stale vector file ${name}`);
    categories.add(parsed.category);
    for (const vector of parsed.vectors) {
      const { id, category = parsed.category, description, expected } = vector;
      assert(id && !byId.has(id), `Duplicate or missing vector ID in ${name}`);
      assert.equal(category, parsed.category, id);
      byId.set(id, vector);
      vectors.push({ id, category, description, expected, tier: coreIds.has(id) ? 'core' : 'adversarial' });
    }
    return [name, sha256(bytes)];
  });
  assert.equal(hashPairs(files), PIN.vectorSetHash, 'Full vector-set hash mismatch');
  assert.deepEqual(files, published.files, 'Vector files disagree with the DIF manifest');
  assert.equal(vectors.length, PIN.vectorCount);
  assert.equal(vectors.length - coreIds.size, PIN.adversarialVectorCount);
  const pairs = core.vectorIds.map((id) => {
    assert(byId.has(id), `Unknown Core vector ${id}`);
    return [id, sha256(canonical(byId.get(id)))];
  });
  assert.equal(hashPairs(pairs), PIN.coreVectorSetHash, 'Core vector-set hash mismatch');
  const manifest = { ...PIN, fullVectorSetHash: PIN.vectorSetHash, categories: [...categories].sort(), files, harness };
  return { manifest, vectors, coreIds };
}

export function verifySuite(root) {
  const dir = join(root, 'suite');
  assertGeneratedSuite(dir);
  const { fetchedAt, ...recorded } = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  const checked = inspectSuite(dir);
  assert.deepEqual(recorded, checked.manifest, 'suite/manifest.json differs from the verified pin. Run npm run fetch-suite.');
  return checked;
}
