import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { checkSubmission } from "../check-submission.mjs";
import { changedPins } from "../suite-watch.mjs";
import { builderEntryErrors, conformanceLabel } from "../lib/builder-entry.mjs";
import * as vocab from "../lib/registry-enums.mjs";
import { badgeState } from "../../site/lib/badge.mjs";
import { catalog } from "../../site/lib/suite.mjs";
import { suiteForTier } from "../lib/tiers.mjs";

const commit = "4".repeat(40);
const template = {
  ...JSON.parse(readFileSync(new URL("../../registry/builders/example-builder.json", import.meta.url))),
  repo: "https://github.com/example/example-builder",
};
const errors = (entry) => builderEntryErrors(entry, {
  filename: entry.slug + ".json", vocab, interopSlugs: new Set(template.standards),
});

function example(tier, oneCategory) {
  const scope = oneCategory ? "subset" : "full";
  const suite = suiteForTier(tier);
  const cases = catalog.vectors.filter((v) => (tier === "all" || v.tier === tier) && (!oneCategory || v.category === oneCategory));
  const results = cases.map(({ id, description, expected, category }) => ({ id, description, expected, category, actual: expected, ok: true }));
  const categories = [...new Set(cases.map((v) => v.category))].sort();
  const report = { adapter: "sample", total: results.length, passed: results.length, failed: 0, skipped: 0, results, allMatched: true, tier };
  const implementation = { name: "Example", version: "1.0.0", repo: template.repo, digest: { gitCommit: commit } };
  const claim = { claim: "kya-os-conformance-claim@v2", implementation, subject: template.homepage, level: "L1", tier, scope, categories, suite, report };
  const pending = { level: "L1", tier, scope, suiteVersion: suite.suiteVersion, status: "in-verification" };
  if (oneCategory) pending.categories = [...categories];
  const entry = { ...template, conformance: pending };
  const rerun = structuredClone(report);
  rerun.results.reverse();
  return { entry, claim, commit, rerun };
}

test("all tiers and their category subsets round-trip through the registry, checker and badges", () => {
  for (const [tier, name, count, proofCount] of [
    ["core", "Core", 86, 19], ["adversarial", "Adversarial only", 581, 84], ["all", "Core + Adversarial", 667, 103],
  ]) {
    for (const category of [undefined, "signed-proof"]) {
      const input = example(tier, category);
      assert.deepEqual(errors(input.entry), []);
      const result = checkSubmission(input);
      assert.equal(result.passed, category ? proofCount : count);
      assert.equal(result.workflowScope, tier + (category ? "/subset" : "/full"));
      assert.equal(conformanceLabel(input.entry.conformance), "L1 " + name + (category ? " subset (signed-proof)" : ""));
      assert.equal(badgeState(input.entry).message, "◌ L1 " + name + (category ? " subset" : "") + " in verification");
    }
  }
});

test("a new submission cannot reuse a mismatched report, subject, commit, release or selection", () => {
  for (const mutate of [
    (x) => { x.commit = "3".repeat(40); },
    (x) => { x.claim.subject = "https://someone-else.example"; },
    (x) => { x.claim.implementation.repo = "https://example.org/another"; },
    (x) => { x.claim.suite.vectorSetHash = catalog.coreVectorSetHash; },
    (x) => { delete x.claim.suite.coreVectorSetHash; },
    (x) => { x.claim.suite.vectorCount = 667; },
    (x) => { x.claim.scope = "subset"; },
    (x) => { x.entry.conformance.level = "L3"; },
    (x) => { x.entry.conformance.status = "verified"; },
    (x) => { x.rerun = example("all").rerun; },
    (x) => { x.rerun.results[0].ok = false; },
    (x) => { x.claim.categories.pop(); },
    (x) => { x.rerun.results.pop(); x.rerun.total--; x.rerun.passed--; },
  ]) {
    const input = example("adversarial");
    mutate(input);
    assert.throws(() => checkSubmission(input), mutate.toString());
  }
  const input = example("core", "signed-proof");
  input.rerun = example("core", "did-key-resolution").rerun;
  assert.throws(() => checkSubmission(input), /coverage differs/);
});

test("tiered entries require the correct version, scope and categories while v1 entries keep their labels", () => {
  const { entry } = example("core", "signed-proof");
  for (const patch of [
    { tier: undefined }, { tier: "combined" }, { categories: ["workload-identity"] },
    { categories: vocab.TIER_CATEGORIES.core }, { scope: "full" }, { suiteVersion: "1.13.0" },
  ]) {
    assert.ok(errors({ ...entry, conformance: { ...entry.conformance, ...patch } }).length, JSON.stringify(patch));
  }
  delete entry.conformance.tier;
  entry.conformance.suiteVersion = "1.13.0";
  assert.deepEqual(errors(entry), []);
  assert.equal(conformanceLabel(entry.conformance), "L1 subset (signed-proof)");
});

test("release watch catches Core-only drift even when all vector files stay the same", () => {
  const manifest = { ...catalog, fullVectorSetHash: catalog.vectorSetHash };
  assert.deepEqual(changedPins(manifest), []);
  assert.deepEqual(changedPins({ ...manifest, coreVectorSetHash: "sha256:" + "b".repeat(64) }), ["coreVectorSetHash"]);
  assert.throws(() => changedPins({ ...manifest, vectorCount: 668 }));
  assert.throws(() => changedPins({ ...manifest, coreVectorSetHash: undefined }));
});
