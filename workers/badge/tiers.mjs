// Independent of the Node signer. Keep old inventories here as new ones
// are added so a new release cannot invalidate a previous attestation.
import { jcsCanonicalize } from "./verify.mjs";

const CORE = "sha256:a3e8668c53c4f1e2b14f5f08f5daa843b2a56e75ee8a6b23be6a9f8698dd9bf5";
const FULL = "sha256:2203c5d0cf559bde05084d8eefbcd7cc82ff0f8df09435318e2161084b7c2463";
const shared = ["audit-integrity", "card-proof", "delegation-chain", "entity-card", "signed-proof", "status-list"];
const coreOnly = ["did-key-resolution", "did-web-resolution", "negotiation"];
const additional = ["agent-deployment", "did-webvh-resolution", "workload-identity"];
const release = { package: "@kya-os/mcp", packageVersion: "1.29.0", suiteVersion: "1.18.0" };

const tiers = {
  core: {
    label: "Core",
    suite: { ...release, vectorSetHash: CORE, vectorCount: 86 },
    categories: [...shared, ...coreOnly],
  },
  adversarial: {
    label: "Adversarial only",
    suite: { ...release, vectorSetHash: FULL, coreVectorSetHash: CORE, vectorCount: 581 },
    categories: [...shared, ...additional],
  },
  all: {
    label: "Core + Adversarial",
    suite: { ...release, vectorSetHash: FULL, vectorCount: 667 },
    categories: [...shared, ...coreOnly, ...additional],
  },
};

async function hashHex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// The legacy path has no tier label. For v2, recompute the signed inventory
// and deterministic ID before constructing any user-facing claim.
export async function credentialTier(credential, schemaBase) {
  const { id, implementation, level, tier, suite, scope, categories } = credential.credentialSubject ?? {};
  const schema = credential.credentialSchema;
  if (tier === undefined) {
    if (schema?.id !== `${schemaBase}/attestation-v1.json` || suite?.suiteVersion === release.suiteVersion) {
      throw new Error("credential missing tier");
    }
    return undefined;
  }
  if (schema?.id !== `${schemaBase}/attestation-v2.json` || schema.type !== "JsonSchema") {
    throw new Error("wrong schema for tiered credential");
  }
  if (typeof tier !== "string" || !Object.hasOwn(tiers, tier)) throw new Error("unknown credential tier");
  // Array.join would coerce singleton arrays to the corresponding strings.
  // Check the signed field types before recomputing the ID or badge text.
  const gitCommit = implementation?.digest?.gitCommit;
  if (typeof id !== "string" || (!/^did:[a-z0-9]+:.+/.test(id) && new URL(id).protocol !== "https:")) {
    throw new Error("invalid credential subject");
  }
  if (!["L1", "L2", "L3"].includes(level)) throw new Error("invalid credential level");
  if (typeof gitCommit !== "string" || !/^[0-9a-f]{40}$/.test(gitCommit)) throw new Error("invalid credential commit");
  const pin = tiers[tier];
  if (jcsCanonicalize(suite) !== jcsCanonicalize(pin.suite)) throw new Error("credential suite does not match tier");
  if (scope === "subset") {
    if (!Array.isArray(categories) || !categories.length || categories.length >= pin.categories.length ||
        categories.some((c, i) => !pin.categories.includes(c) || (i && categories[i - 1] >= c))) {
      throw new Error("invalid tier subset");
    }
  } else if (scope !== "full" || categories !== undefined) {
    throw new Error("invalid tier scope");
  }
  const claim = ["kya-conf-id-v2", id, gitCommit, suite.suiteVersion, suite.vectorSetHash, tier, suite.coreVectorSetHash ?? "",
    level, scope, await hashHex(jcsCanonicalize(categories ?? []))];
  const digest = await hashHex(claim.join("\0"));
  if (credential.id !== `urn:kya:conf:${digest.slice(0, 32)}`) throw new Error("credential id does not match its tier claim");
  return pin.label;
}
