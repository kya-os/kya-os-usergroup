#!/usr/bin/env node
// Compare an independently produced local report with the submission and
// pending registry entry. Never fetch or execute code from a submitted URL.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { CLAIM_TYPE, isPublicHttpsUrl, repositoryUrl, validateCoverage } from "../conformance/starter/scripts/coverage.mjs";
import { catalog } from "../site/lib/suite.mjs";
import { suiteForTier } from "./lib/tiers.mjs";
import { validateRegistry } from "./validate.mjs";

function requireMatch(condition, message) {
  if (!condition) throw new Error(message);
}

export function checkSubmission({ entry, claim, rerun, commit }) {
  const pending = entry?.conformance;
  requireMatch(pending?.status === "in-verification", "Expected an in-verification registry entry");
  requireMatch(claim?.claim === CLAIM_TYPE, "Expected a v2 submission. Review legacy claims against their original pin.");
  const { implementation, tier, scope, level, subject } = claim;
  requireMatch(isPublicHttpsUrl(subject) && [entry.homepage, entry.repo].includes(subject), "Claim subject differs from the entry");
  requireMatch(typeof commit === "string" && /^[a-f0-9]{40}$/.test(commit) && commit === implementation?.digest?.gitCommit,
    "Independent checkout differs from the submitted commit");
  const repo = repositoryUrl(implementation.repo);
  requireMatch(repo && (!entry.repo || repo === repositoryUrl(entry.repo)), "Implementation repo differs from the entry");
  for (const [key, max] of [["name", 80], ["version", 64]]) {
    const value = implementation[key];
    requireMatch(typeof value === "string" && value.trim() && value.length <= max, `Invalid implementation ${key}`);
  }
  requireMatch(level === pending.level && tier === pending.tier && scope === pending.scope,
    "Level, tier or scope differs from the pending claim");
  const suite = suiteForTier(tier);
  requireMatch(pending.suiteVersion === suite.suiteVersion && isDeepStrictEqual(claim.suite, suite),
    "Wrong suite version, inventory or hash for the requested tier");

  // Each accepted category is complete. Matching the same categories in
  // the same tier therefore also matches every executed ID and decision.
  const submitted = validateCoverage(claim.report, catalog, { tier, scope });
  const observed = validateCoverage(rerun, catalog, { tier, scope });
  requireMatch(isDeepStrictEqual(submitted, observed) && isDeepStrictEqual(observed.suite, suite),
    "Independent coverage differs from the submitted report or release");
  requireMatch(isDeepStrictEqual(claim.categories, observed.categories), "Claim categories differ from the tested categories");
  requireMatch(isDeepStrictEqual(pending.categories, scope === "subset" ? observed.categories : undefined),
    "Registry categories differ from the tested categories");

  return {
    slug: entry.slug, commit, level, tier, scope,
    workflowScope: `${tier}/${scope}`,
    categories: pending.categories ?? [],
    passed: rerun.passed, suite,
  };
}

function main() {
  const options = Object.fromEntries(["slug", "commit", "claim", "rerun"].map((key) => [key, { type: "string" }]));
  const { values } = parseArgs({ options });
  for (const key of Object.keys(options)) requireMatch(values[key], `Missing --${key}`);
  const { entries, errors } = validateRegistry();
  requireMatch(!errors.length, errors.join("\n"));
  const entry = entries.find((candidate) => candidate.slug === values.slug);
  const read = (path) => JSON.parse(readFileSync(path, "utf8"));
  const result = checkSubmission({ entry, claim: read(values.claim), rerun: read(values.rerun), commit: values.commit });
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    main();
  } catch (error) {
    console.error(`Submission check failed: ${error.message}`);
    process.exitCode = 1;
  }
}
