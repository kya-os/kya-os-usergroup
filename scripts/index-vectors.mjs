// Regenerate the public catalog from committed DIF data, even in a dirty checkout.
// Usage: node scripts/index-vectors.mjs /path/to/kya-os-mcp
// Needs GitHub access for the release coverage report. Site builds stay offline.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, createPublicKey, verify } from "node:crypto";
import { writeFileSync } from "node:fs";
import { HARNESS, PIN } from "../conformance/starter/scripts/pin.mjs";
import { assertEveryPythonModulePinned } from "../conformance/starter/scripts/verify-suite.mjs";
import { AUTHORITY_SCENARIOS } from "../site/lib/constants.mjs";
import { verifyAuthority } from "../site/lib/authority.mjs";
import { canonicalize } from "./lib/jcs.mjs";
import { releaseCoverage, reportFile } from "./release-coverage.mjs";

const repo = process.argv[2];
assert(repo, "Usage: node scripts/index-vectors.mjs /path/to/kya-os-mcp");
const { commit } = PIN;
const git = (...args) => execFileSync("git", ["-C", repo, "--no-replace-objects", ...args], {
  maxBuffer: 16 * 1024 * 1024,
});
const read = (path) => git("show", `${commit}:${path}`);
const digest = (data) => createHash("sha256").update(data).digest("hex");
const hashPairs = (pairs) => `sha256:${digest(canonicalize(pairs))}`;

// Check the full upstream Python inventory here so standalone installs
// don't depend on GitHub's directory API. Never infer it from the starter.
const upstream = git("ls-tree", "--name-only", "-z", `${commit}:conformance`).toString().split("\0");
assertEveryPythonModulePinned(upstream);
assertEveryPythonModulePinned();
assert.equal(digest(read("conformance/verify.py")), HARNESS["verify.py"], "Python verifier differs from the starter");

const manifest = JSON.parse(read("conformance/SUITE-MANIFEST.json"));
const core = JSON.parse(read("conformance/core-tier.json"));
const pkg = JSON.parse(read("package.json"));
const release = `v${pkg.version}`;
const { suiteVersion, vectorSetHash, coreVectorSetHash, coreVectorCount, adversarialVectorCount, vectorCount } = manifest;
assert.deepEqual(manifest.pinnedAt, { package: "@kya-os/mcp", packageVersion: pkg.version });
assert.equal(release, PIN.ref);
for (const field of ["suiteVersion", "vectorSetHash", "coreVectorSetHash", "vectorCount", "coreVectorCount", "adversarialVectorCount"]) {
  assert.equal(manifest[field], PIN[field], `Pin mismatch for ${field}`);
}
assert.equal(core.suiteVersion, suiteVersion);
assert.equal(core.tier, "core");
const coreIds = new Set(core.vectorIds);
assert.deepEqual(core.vectorIds, [...coreIds].sort(), "Core IDs must be sorted and unique");

// The suite hashes committed bytes per file and canonical JSON per Core vector.
// Enumerate only the normative directory. Reference overlays have separate rules.
const names = git("ls-tree", "--name-only", `${commit}:conformance/vectors`)
  .toString().split("\n").filter((name) => name.endsWith(".json")).sort();
const vectors = [];
const byId = new Map();
const files = names.map((file) => {
  const bytes = read(`conformance/vectors/${file}`);
  const text = bytes.toString("utf8");
  const suite = JSON.parse(text);
  assert.equal(suite.version, suiteVersion, file);
  // Only the top-level vector IDs have this indentation. Fail on format drift
  // instead of linking to an unrelated nested credential or DID.
  const lines = text.split("\n");
  let cursor = 0;
  for (const vector of suite.vectors) {
    const { id, category = suite.category, description, expected } = vector;
    assert(typeof id === "string" && id && !byId.has(id), `Missing or duplicate ID in ${file}: ${id}`);
    assert.equal(category, suite.category, id);
    assert(typeof description === "string" && description.trim(), id);
    assert(["pass", "fail"].includes(expected), id);
    cursor = lines.indexOf(`      "id": ${JSON.stringify(id)},`, cursor) + 1;
    assert(cursor, `Cannot locate ${id} in ${file}`);
    const tier = coreIds.has(id) ? "core" : "adversarial";
    vectors.push({ id, category, tier, description, expected, file, line: cursor });
    byId.set(id, vector);
  }
  return [file, digest(bytes)];
});

assert.deepEqual(files, manifest.files, "Vector files disagree with the suite manifest");
assert.equal(hashPairs(files), vectorSetHash);
assert.equal(manifest.fullVectorSetHash, vectorSetHash);
const corePairs = core.vectorIds.map((id) => {
  assert(byId.has(id), `Unknown Core vector: ${id}`);
  return [id, digest(canonicalize(byId.get(id)))];
});
assert.equal(hashPairs(corePairs), coreVectorSetHash);
assert.equal(vectors.length, vectorCount);
assert.equal(coreIds.size, coreVectorCount);
assert.equal(vectors.length - coreIds.size, adversarialVectorCount);

// Include only the public data needed to repeat the two signature checks.
const samples = ["signed-proof/valid-basic", "signed-proof/tampered-signature"].map((id, i) => {
  assert(coreIds.has(id), `Demo vector is missing from Core: ${id}`);
  const { input, expected } = byId.get(id);
  const { proof: { jws }, publicKeyJwk } = input;
  assert.equal(publicKeyJwk.d, undefined);
  const key = createPublicKey({ key: publicKeyJwk, format: "jwk" });
  const [header, payload, signature] = jws.split(".");
  const valid = verify(null, Buffer.from(`${header}.${payload}`), key, Buffer.from(signature, "base64url"));
  assert.equal(valid, i === 0, id);
  assert.equal(valid, expected === "pass", id);
  return { id, jws, publicKeyJwk };
});

// For the four fixed examples, resolve each public key from the pinned DID
// document here. The browser checks the exact signed bytes and reads the
// permissions from those bytes. Never send expected decisions to the verifier.
function envelope(document, documents) {
  const { proof, ...body } = document;
  const did = documents[body.issuer];
  assert.equal(did.id, body.issuer);
  assert.equal(proof.type, "Ed25519Signature2020");
  assert.equal(proof.proofPurpose, "assertionMethod");
  assert(did.assertionMethod.includes(proof.verificationMethod));
  const method = did.verificationMethod.find((key) => key.id === proof.verificationMethod);
  assert.equal(method.controller, body.issuer);
  const jwk = method.publicKeyJwk;
  assert(jwk.kty === "OKP" && jwk.crv === "Ed25519" && !("d" in jwk));
  return { message: canonicalize(body), key: jwk.x, signature: proof.proofValue };
}

const examples = {};
for (const [, id] of AUTHORITY_SCENARIOS) {
  assert(coreIds.has(id), `Missing Core example: ${id}`);
  const { input, expected } = byId.get(id);
  const { serverDid, didDocuments, leaf, ancestors = [], credential, statusLists } = input;
  assert(ancestors.length <= 1);
  const example = { serverDid, grant: envelope(leaf ?? credential, didDocuments) };
  if (ancestors.length) example.parent = envelope(ancestors[0], didDocuments);
  if (credential) example.list = envelope(statusLists[credential.credentialStatus.statusListCredential], didDocuments);
  const result = await verifyAuthority(example);
  assert.equal(result === "allowed" ? "pass" : "fail", expected, id);
  examples[id] = example;
}

// Reference overlays may add expectations to an existing case or add a
// whole case. Only the latter increases the optional run's count.
const referenceFiles = git("ls-tree", "--name-only", `${commit}:conformance/reference`)
  .toString().split("\n").filter((file) => file.endsWith(".json"));
const referenceIds = new Set(byId.keys());
for (const file of referenceFiles) {
  const overlay = JSON.parse(read(`conformance/reference/${file}`));
  assert.equal(overlay.version, suiteVersion);
  for (const { id } of overlay.vectors) {
    assert(id && !referenceIds.has(id), `Missing or duplicate reference ID in ${file}`);
    referenceIds.add(id);
  }
}

const index = {
  release, commit, suiteVersion, vectorSetHash, coreVectorSetHash,
  coreVectorCount, adversarialVectorCount, vectorCount, referenceInclusiveCount: referenceIds.size, vectors, samples,
};
const coverage = await releaseCoverage();
writeFileSync(reportFile, JSON.stringify(coverage, null, 2) + "\n");
writeFileSync(new URL("../site/assets/authority.json", import.meta.url), JSON.stringify(examples, null, 2) + "\n");
writeFileSync(new URL("../site/assets/vectors.json", import.meta.url), JSON.stringify(index) + "\n");
console.log(`Indexed suite ${suiteVersion} from ${release}: ${coreVectorCount} Core + ${adversarialVectorCount} Adversarial = ${vectorCount}.`);
