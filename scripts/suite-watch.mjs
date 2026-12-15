#!/usr/bin/env node
/**
 * suite-watch.mjs — daily drift check between the upstream conformance suite
 * and everything this repo pins against it.
 *
 * Upstream truth: conformance/SUITE-MANIFEST.json on main in
 * decentralized-identity/kya-os-mcp (suite version, Core and full hashes, counts
 * gated upstream by the suite-immutability tests).
 *
 * Local claims checked:
 *   1. The starter release in
 *      conformance/starter/scripts/pin.mjs. Stale pin => exit 1.
 *   2. Registry conformance claims — registry/builders/*.json entries whose
 *      `conformance.suiteVersion` is behind the current suite. These are NOT
 *      failures (a claim verified at 1.0.0 stays true), but they are listed so
 *      re-verification is a visible decision, not silent rot.
 *
 * A pin is an attestation, so this script never rewrites one. It makes
 * staleness loud (same philosophy as probe.yml: the site must never invent
 * freshness) and prints a ready-to-file markdown report on drift; the CI
 * workflow turns that into a single deduplicated issue for a human to act on.
 *
 * Exit codes: 0 in sync, 1 starter pin drifted, 2 cannot reach upstream
 * (transient - the workflow warns and passes), 3 local parse/contract
 * failure (the watcher itself is broken - the workflow MUST fail, or an
 * invalid pin would wear an outage's disguise and rot silently).
 */

import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PIN } from "../conformance/starter/scripts/pin.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_URL =
  "https://raw.githubusercontent.com/decentralized-identity/kya-os-mcp/main/conformance/SUITE-MANIFEST.json";
const BUILDERS_DIR = join(ROOT, "registry/builders");

function semverLt(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) < (pb[i] ?? 0);
  }
  return false;
}

export function changedPins(manifest) {
  const fields = ["suiteVersion", "vectorSetHash", "coreVectorSetHash", "vectorCount", "coreVectorCount", "adversarialVectorCount"];
  for (const pin of [manifest, PIN]) {
    if (!/^\d+\.\d+\.\d+$/.test(pin?.suiteVersion) ||
        ![pin.vectorSetHash, pin.coreVectorSetHash].every((v) => /^sha256:[a-f0-9]{64}$/.test(v)) ||
        ![pin.coreVectorCount, pin.adversarialVectorCount, pin.vectorCount].every((v) => Number.isSafeInteger(v) && v > 0) ||
        pin.coreVectorCount + pin.adversarialVectorCount !== pin.vectorCount) {
      throw new Error("Invalid suite pin, expected two hashes and consistent tier counts");
    }
  }
  if (manifest.fullVectorSetHash !== manifest.vectorSetHash) throw new Error("Conflicting full suite hashes");
  return fields.filter((key) => manifest[key] !== PIN[key]);
}

async function main() {
  let manifest;
  try {
    const res = await fetch(MANIFEST_URL, {
      headers: { "user-agent": "kya-os-usergroup-suite-watch" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    manifest = await res.json();
  } catch (err) {
    console.error(`Cannot reach upstream SUITE-MANIFEST (${err.message}).`);
    process.exit(2);
  }
  const changes = changedPins(manifest);
  const { suiteVersion, vectorSetHash } = manifest;
  const pinnedRef = PIN.ref;

  const staleClaims = [];
  for (const file of readdirSync(BUILDERS_DIR).filter((f) => f.endsWith(".json"))) {
    const entry = JSON.parse(readFileSync(join(BUILDERS_DIR, file), "utf8"));
    const claimed = entry?.conformance?.suiteVersion;
    if (claimed && semverLt(claimed, suiteVersion)) {
      staleClaims.push({ file, claimed, status: entry.conformance.status });
    }
  }

  const pinFresh = changes.length === 0;
  if (pinFresh && staleClaims.length === 0) {
    console.log(
      `OK — starter pin (${pinnedRef}) matches suite ${suiteVersion} (${vectorSetHash}); all registry claims current.`
    );
    return;
  }

  // Markdown report, consumed verbatim as the issue body by suite-watch.yml.
  const lines = [
    `DIF suite **${suiteVersion}** covers ${manifest.coreVectorCount} Core and ${manifest.adversarialVectorCount} additional cases.`,
    `- Core \`${manifest.coreVectorSetHash}\``,
    `- Full \`${vectorSetHash}\``,
    "",
  ];
  if (!pinFresh) {
    lines.push(
      `- [ ] Starter ${pinnedRef} differs in ${changes.join(", ")}. Review the release, update the starter pin and harness digests, regenerate the explorer and check both hashes. Retain historic verification rules.`
    );
  }
  for (const { file, claimed, status } of staleClaims) {
    lines.push(`- [ ] \`registry/builders/${file}\` records suite **${claimed}** (${status}). A new claim requires a fresh run.`);
  }
  lines.push("", "Existing claims keep their recorded versions. This check changes no pins or credentials.");
  console.log(lines.join("\n"));
  process.exit(pinFresh ? 0 : 1);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 3;
  });
}
