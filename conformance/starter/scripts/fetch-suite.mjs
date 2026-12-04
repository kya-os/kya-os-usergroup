#!/usr/bin/env node
/**
 * Fetch the KYA-OS conformance suite at a pinned commit.
 *
 * The @kya-os/mcp npm tarball does NOT ship conformance/ (its files allowlist is
 * dist, schemas, and docs), so the suite is fetched straight from GitHub.
 * EVERY file is fetched at PINNED_COMMIT, the commit SHA the release tag
 * PINNED_REF resolved to when the pin was taken - tags can move, commit SHAs
 * cannot. Written to suite/:
 *
 *   suite/types.ts       the ConformanceAdapter contract
 *   suite/loader.ts      vector loader (shape validation, id dedupe)
 *   suite/runner.ts      runConformance + report formatting
 *   suite/verify.py      the pure-stdlib Python cross-verifier (BYO-harness precedent)
 *   suite/*.py           the modules verify.py imports, beside it as upstream
 *   suite/unseen-code-points.json  data delegation_ref.py reads beside itself
 *   suite/vectors/*.json the committed vector files, byte-for-byte
 *   suite/manifest.json  what was fetched: ref, commit, versions, per-file
 *                        digests (vectors under `files`, harness under
 *                        `harness`), vectorSetHash
 *
 * Run the Python cross-verifier against the fetched vectors with
 * `python3 suite/verify.py` (it reads suite/vectors/ beside itself).
 *
 * Two integrity checks, both fail-loud:
 *   - Each downloaded harness file (the code you will EXECUTE) is verified
 *     against its pinned sha256 in EXPECTED_HARNESS_HASHES.
 *   - The vector-set hash is computed with the exact published recipe and
 *     verified against EXPECTED_VECTOR_SET_HASH. The printed hash is what
 *     you compare against the signed suite manifest for the release you pin.
 *
 * Vector-set hash recipe (implemented exactly, do not improvise; it covers
 * the vector files ONLY - harness digests live in manifest.harness and never
 * enter this recipe, which must keep matching the reference SUITE-MANIFEST):
 *   1. For each vector file, SHA-256 of the raw committed bytes.
 *   2. Build an array of [filename, hexdigest] pairs, sorted by filename.
 *   3. Canonicalize that array with RFC 8785 JCS.
 *   4. SHA-256 the JCS bytes; prefix "sha256:".
 *
 * Node builtins only: global fetch + node:crypto/node:fs/node:path.
 * Set GITHUB_TOKEN to raise the GitHub API rate limit (CI does this).
 */

import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'decentralized-identity/kya-os-mcp';
const PINNED_REF = 'v1.27.0';
/**
 * The commit SHA that PINNED_REF resolved to when the pin was taken
 * (`git ls-remote` / the GitHub refs API). Every file is fetched at THIS
 * SHA, never at the tag: tags can be moved after the fact, commits cannot.
 */
const PINNED_COMMIT = '3b32d94fdde650c85f7a6073dd988be97a9752a3';
const SUITE_PACKAGE = '@kya-os/mcp';

/**
 * The vector-set hash of the suite at PINNED_COMMIT. When bumping the pin,
 * update PINNED_REF, PINNED_COMMIT, EXPECTED_VECTOR_SET_HASH, and
 * EXPECTED_HARNESS_HASHES together, and check the new vector-set hash
 * against the signed suite manifest for that release before trusting it.
 */
const EXPECTED_VECTOR_SET_HASH =
  'sha256:e43d1dda1b429c4d08f5f376d6a0ee3952fed53af855978d6dd278145f571633';

/**
 * Harness files fetched alongside the vectors, each pinned to its sha256 at
 * PINNED_COMMIT. These are the files this starter EXECUTES, so each download
 * is verified against its pin and any drift fails loudly. Each is written to
 * suite/ under its upstream name, flat, as it sits in upstream conformance/.
 *
 * The TypeScript harness (types.ts, loader.ts, runner.ts) imports only
 * Node.js built-ins and its own three files; upstream keeps it that way on
 * purpose so it can be copied beside the vectors.
 *
 * Since v1.23.0, verify.py is a driver that imports its checks from Python
 * modules beside it, and those modules import each other. The pin covers the
 * whole import closure of verify.py: every conformance/*.py at PINNED_COMMIT,
 * since each one is in that closure. Beyond each other, they import only the
 * Python standard library. delegation_ref.py also opens
 * unseen-code-points.json from its own directory at import time, so that data
 * file is pinned and fetched too. Without them, `python3 suite/verify.py`
 * fails on its first import. fetch-suite refuses a pin that leaves any
 * conformance/*.py out of this map (see assertEveryPythonModulePinned).
 */
const EXPECTED_HARNESS_HASHES = {
  'types.ts': '379c974e5d5ee6a0792c612b26adaae2891394a0d9570b24d313288bbcc94904',
  'loader.ts': '33c015b4de6d9bb447fc094317279947ba7557904e665e3fc5e2d560cffa7fdd',
  'runner.ts': '0f6e0f8830464f3b9ff95dc7e36849397c1113e4138558fc096c9879547d8498',
  'verify.py': '28d37e1a56a0c5dc1fb5b1b21f1612e611b3c1d616504b690ea1f603fadd3866',
  // The modules verify.py imports, directly or through each other.
  'audit_merkle.py': 'd0295a8ebe90a5399a387b63535c9a7a8aab0987c1d8022465b84a6608db00a5',
  'base64url.py': 'cb3e2fa1bdcc5d11f8edb4681817809af2181cc0e4f092c3d2406f93d77a94b9',
  'card_proof.py': 'aac672d50cf3fdd28e3ede0a83e4f1fdd81fb4ac77f18f43f2b548cb64de1366',
  'chain_binding.py': '445ba82a3fd5569bcad59042daf70c5d66b1bc3cc6581c70f56217a11a49c95a',
  'delegation_cases.py': '15e2f7d15ff4f3b8938f6272d415cee6c4bc7077991299311822d80d93626392',
  'delegation_ref.py': '4f39564e59eae16cb7cee46860568ee67c0c27bb24fb6c9d423ece4943cbf409',
  'digests.py': '95d44715e566791a2f6c793224d87a6c6ec839e94bfe66091b55ea37829b34c5',
  'ed25519.py': '87ce59af2004a123f5cd0e80183875d3990b0f424f8a9ff604dcbf38146fe834',
  'proof_cases.py': '7a5b7ddd59e68d33de5e78ecb28ce8f2f02ca70aba89e3e8c564d7878b2fbc62',
  'proof_key.py': 'dbc3082f61a93885b4626ee0b0e93d0e80120dd97c08382f1f84d749adc635d8',
  'request_binding.py': 'cd8b10166b93a50cb7e124ce7cbd8fe3414f1f499e3d2cab80e05f3c8e9a1e00',
  'response_proof.py': '41358c384ed0a3d2d2e31720f31ed580671953b1a3acf3ff4ac8109f416b5b65',
  'signed_form.py': '9d6941a96c6a4a29ad13d6fda9f0f9ffd7920503d90563601a2e98b2029fa015',
  'status_list.py': 'f3913747408219daef2454cff0479799be87b1379af376b0a9771a7931209389',
  'strict_json.py': '03b8c414133d56c34e6b5906a45244ec2e3437909ec583b3bf42253351a784b0',
  // Data delegation_ref.py reads from its own directory.
  'unseen-code-points.json': '9821a7f7c4dc8fffe957ee3bec861a68a31b4b4998750e6230371f4b9c041699',
};
const HARNESS_FILES = Object.keys(EXPECTED_HARNESS_HASHES);

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SUITE_DIR = join(ROOT, 'suite');
const VECTORS_DIR = join(SUITE_DIR, 'vectors');

function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * RFC 8785 (JCS) canonicalization, minimal on purpose. The value canonicalized
 * here is exactly an array of [string, string] pairs whose strings are ASCII
 * filenames and lowercase hex digests. For that narrow shape, JSON.stringify IS
 * the JCS form: JCS differs from compact JSON.stringify only in object key
 * ordering (no objects here), number formatting (no numbers here), and string
 * escaping of characters that these ASCII strings never contain. Arrays keep
 * their order in JCS, and we sort the pairs by filename before serializing.
 */
function jcsCanonicalizePairs(pairs) {
  return JSON.stringify(pairs);
}

function computeVectorSetHash(fileDigestPairs) {
  const sorted = [...fileDigestPairs].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const jcs = jcsCanonicalizePairs(sorted);
  return `sha256:${sha256Hex(Buffer.from(jcs, 'utf8'))}`;
}

async function fetchBytes(url, accept) {
  const headers = { 'user-agent': 'kya-os-conformance-starter' };
  if (accept) headers.accept = accept;
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

function rawUrl(path) {
  return `https://raw.githubusercontent.com/${REPO}/${PINNED_COMMIT}/${path}`;
}

/** The names of the files in `dir` at the pinned commit that end in `extension`, sorted. */
async function listFileNames(dir, extension) {
  const url = `https://api.github.com/repos/${REPO}/contents/${dir}?ref=${PINNED_COMMIT}`;
  const listing = JSON.parse((await fetchBytes(url, 'application/vnd.github+json')).toString('utf8'));
  if (!Array.isArray(listing)) {
    throw new Error(`Unexpected GitHub contents response for ${url}`);
  }
  return listing
    .filter((entry) => entry?.type === 'file' && typeof entry?.name === 'string' && entry.name.endsWith(extension))
    .map((entry) => entry.name)
    .sort();
}

/** List conformance/vectors/*.json at the pinned commit (no filenames hardcoded; the hash is the pin). */
async function listVectorFileNames() {
  const names = await listFileNames('conformance/vectors', '.json');
  if (names.length === 0) {
    throw new Error(`No vector files found at ${REPO}@${PINNED_COMMIT} conformance/vectors/`);
  }
  return names;
}

/**
 * Refuse a pin whose EXPECTED_HARNESS_HASHES leaves out a Python module that
 * sits beside verify.py at the pinned commit. Upstream keeps only verify.py
 * and the modules it imports there, so a module missing from the pin would
 * make `python3 suite/verify.py` fail on import. This catches it when the pin
 * is bumped, not when someone first runs the cross-verifier.
 */
async function assertEveryPythonModulePinned() {
  const unpinned = (await listFileNames('conformance', '.py')).filter((name) => !(name in EXPECTED_HARNESS_HASHES));
  if (unpinned.length > 0) {
    throw new Error(
      `conformance/ at ${PINNED_COMMIT} has Python modules EXPECTED_HARNESS_HASHES does not pin: ${unpinned.join(', ')}.\n` +
        'verify.py imports the modules beside it; pin each one (and any data file it reads) when bumping the pin.',
    );
  }
}

async function main() {
  console.log(`Fetching KYA-OS conformance suite: ${REPO} @ ${PINNED_REF} (commit ${PINNED_COMMIT})`);

  await assertEveryPythonModulePinned();

  rmSync(SUITE_DIR, { recursive: true, force: true });
  mkdirSync(VECTORS_DIR, { recursive: true });

  const harnessDigestPairs = [];
  for (const file of HARNESS_FILES) {
    const bytes = await fetchBytes(rawUrl(`conformance/${file}`));
    const digest = sha256Hex(bytes);
    if (digest !== EXPECTED_HARNESS_HASHES[file]) {
      throw new Error(
        `Harness file ${file} sha256 mismatch:\n  expected: ${EXPECTED_HARNESS_HASHES[file]}\n  computed: ${digest}\n` +
          'The fetched harness is not the byte-identical harness this starter pins. Refusing to write executable code that drifted from its pin.',
      );
    }
    writeFileSync(join(SUITE_DIR, file), bytes);
    harnessDigestPairs.push([file, digest]);
    console.log(`  suite/${file} (${bytes.length} bytes, sha256 verified)`);
  }

  const vectorNames = await listVectorFileNames();
  const fileDigestPairs = [];
  // A category can span several vector files (since v1.23.0, e.g.
  // status-list.json and status-list-authority.json), so the categories are
  // a set, not one per file.
  const categories = new Set();
  const vectorFormatVersions = new Set();
  let vectorCount = 0;

  for (const name of vectorNames) {
    const bytes = await fetchBytes(rawUrl(`conformance/vectors/${name}`));
    writeFileSync(join(VECTORS_DIR, name), bytes);
    fileDigestPairs.push([name, sha256Hex(bytes)]);

    const parsed = JSON.parse(bytes.toString('utf8'));
    if (typeof parsed?.category !== 'string' || typeof parsed?.version !== 'string' || !Array.isArray(parsed?.vectors)) {
      throw new Error(`Vector file ${name} does not match the published VectorFile shape`);
    }
    categories.add(parsed.category);
    vectorFormatVersions.add(parsed.version);
    vectorCount += parsed.vectors.length;
    console.log(`  suite/vectors/${name} (${parsed.category}, ${parsed.vectors.length} vectors)`);
  }

  if (vectorFormatVersions.size !== 1) {
    throw new Error(`Vector files disagree on format version: ${[...vectorFormatVersions].join(', ')}`);
  }
  const suiteVersion = [...vectorFormatVersions][0];

  const packageJson = JSON.parse((await fetchBytes(rawUrl('package.json'))).toString('utf8'));
  if (packageJson.name !== SUITE_PACKAGE) {
    throw new Error(`Pinned ref package is ${packageJson.name}, expected ${SUITE_PACKAGE}`);
  }

  const vectorSetHash = computeVectorSetHash(fileDigestPairs);

  const manifest = {
    repo: REPO,
    ref: PINNED_REF,
    commit: PINNED_COMMIT,
    package: SUITE_PACKAGE,
    packageVersion: packageJson.version,
    suiteVersion,
    categories: [...categories].sort(),
    vectorCount,
    // `files` is the VECTOR files only - it is the input to the vector-set
    // hash recipe and must keep matching the reference SUITE-MANIFEST.
    // Harness digests live in the separate `harness` array below.
    files: [...fileDigestPairs].sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    harness: [...harnessDigestPairs].sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    vectorSetHash,
    fetchedAt: new Date().toISOString(),
  };
  writeFileSync(join(SUITE_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  console.log('');
  console.log(`Suite: ${SUITE_PACKAGE}@${packageJson.version} (vector format ${suiteVersion})`);
  console.log(`Categories (${manifest.categories.length}): ${manifest.categories.join(', ')}`);
  console.log(`Vectors: ${vectorCount} across ${vectorNames.length} files`);
  console.log(`vectorSetHash: ${vectorSetHash}`);
  console.log('Compare this hash against the signed suite manifest for the pinned release.');

  if (vectorSetHash !== EXPECTED_VECTOR_SET_HASH) {
    console.error('');
    console.error(`ERROR: vector-set hash mismatch.`);
    console.error(`  expected: ${EXPECTED_VECTOR_SET_HASH}`);
    console.error(`  computed: ${vectorSetHash}`);
    console.error('The fetched suite is not the byte-identical suite this starter pins.');
    console.error('If you intentionally bumped the pin, update PINNED_REF, PINNED_COMMIT, EXPECTED_VECTOR_SET_HASH, and EXPECTED_HARNESS_HASHES together after checking the signed suite manifest.');
    process.exit(1);
  }

  console.log('Vector-set hash verified against the pinned expectation.');
}

main().catch((error) => {
  console.error(`fetch-suite failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
