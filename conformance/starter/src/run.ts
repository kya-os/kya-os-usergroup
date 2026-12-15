/**
 * Run the pinned conformance vectors through YOUR adapter and write report.json.
 *
 * Uses the FETCHED harness (suite/loader.ts + suite/runner.ts), which
 * scripts/fetch-suite.mjs downloads at a pinned commit SHA and verifies
 * file-by-file against pinned sha256 hashes before writing, so the vector
 * validation and report shape are exactly the published ones, not a local
 * fork and not whatever a moved tag now points at.
 *
 * A category whose adapter method is still the NotImplementedError stub is
 * recorded as skipped in the report. A partial implementation can claim
 * only the categories it ran within the selected tier. A method that
 * answers any vector is reported in full. Any subsequent
 * NotImplementedError it throws for other inputs counts as a mismatch.
 *
 * Exit codes: 0 = every reported vector matched, 1 = mismatches (report still
 * written), 2 = suite not fetched or harness error, 3 = no method implemented.
 * Every run deletes report.json first, so an exit that writes no report leaves
 * none behind for `npm run claim` to pick up.
 */

import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { filterVectorsByTier, loadCoreVectorIds, loadVectors } from '../suite/loader.js';
import { runConformance, type ConformanceReport, type VectorRunResult } from '../suite/runner.js';
import type { ConformanceAdapter, ConformanceVector, VectorTier } from '../suite/types.js';
import { StarterAdapter } from './adapter.js';

// Compiled location is dist/src/run.js, so the repo root is two levels up.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const VECTORS_DIR = join(ROOT, 'suite', 'vectors');
const REPORT_PATH = join(ROOT, 'report.json');

/** The adapter method the runner calls for each category. */
const CATEGORY_METHOD = {
  'signed-proof': 'verifySignedProof',
  'delegation-chain': 'verifyDelegationChain',
  'status-list': 'verifyStatusList',
  'did-key-resolution': 'resolveDidKey',
  'did-web-resolution': 'resolveDidWeb',
  'did-webvh-resolution': 'resolveDidWebvh',
  'agent-deployment': 'verifyAgentDeployment',
  'workload-identity': 'verifyWorkloadIdentity',
  'card-proof': 'verifyCardProof',
  'entity-card': 'verifyEntityCard',
  'audit-integrity': 'verifyAuditIntegrity',
  negotiation: 'evaluateNegotiation',
} as const satisfies Record<ConformanceVector['category'], keyof ConformanceAdapter>;

/**
 * Wrap the adapter to record which methods only ever threw NotImplementedError.
 * Matched by name, so it works whether or not adapter.ts still defines the class.
 */
function trackStubs(adapter: ConformanceAdapter): {
  adapter: ConformanceAdapter;
  stubbedOnly: () => Set<string>;
} {
  const stubbed = new Set<string>();
  const answered = new Set<string>();
  const tracked = new Proxy(adapter, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver);
      if (typeof value !== 'function') return value;
      return async (...args: unknown[]) => {
        const method = String(property);
        try {
          const result: unknown = await value.apply(target, args);
          answered.add(method);
          return result;
        } catch (error) {
          const stub = error instanceof Error && error.name === 'NotImplementedError';
          (stub ? stubbed : answered).add(method);
          throw error;
        }
      };
    },
  });
  return {
    adapter: tracked,
    stubbedOnly: () => new Set([...stubbed].filter((method) => !answered.has(method))),
  };
}

// Keep one row per selected ID. Only methods that never answered may be
// skipped. A throw after any answer remains a harness failure.
function classify(report: ConformanceReport, stubs: ReadonlySet<string>, tier: VectorTier) {
  const results = report.results.map((r): VectorRunResult => {
    if (!stubs.has(CATEGORY_METHOD[r.category])) return r;
    const { detail, ...rest } = r;
    return { ...rest, actual: 'skipped', ok: false };
  });
  const skipped = results.filter((r) => r.actual === 'skipped').length;
  const failed = results.length - report.passed - skipped;
  return { ...report, tier, results, skipped, failed, allMatched: failed === 0 };
}

function requestedTier(): VectorTier {
  const { values } = parseArgs({ options: { tier: { type: 'string' } } });
  const envTier = process.env.CLAIM_TIER || undefined;
  if (values.tier !== undefined && envTier !== undefined && envTier !== values.tier) {
    throw new Error('--tier disagrees with CLAIM_TIER');
  }
  const tier = values.tier ?? envTier ?? 'core';
  if (tier !== 'core' && tier !== 'adversarial' && tier !== 'all') {
    throw new Error('Use --tier core, --tier adversarial or --tier all.');
  }
  return tier;
}

async function main(): Promise<void> {
  // report.json is gitignored, so a clean tree does not show it is stale.
  rmSync(REPORT_PATH, { force: true });

  if (!existsSync(VECTORS_DIR)) {
    console.error(`No fetched suite at ${VECTORS_DIR}. Run \`npm run fetch-suite\` first.`);
    process.exit(2);
  }

  const tier = requestedTier();
  const coreIds = loadCoreVectorIds(join(ROOT, 'suite', 'core-tier.json'));
  const vectors = filterVectorsByTier(loadVectors(VECTORS_DIR), tier, coreIds);
  console.log(`Running ${tier} (${vectors.length} vectors)`);
  const { adapter, stubbedOnly } = trackStubs(new StarterAdapter());
  const report = classify(await runConformance(adapter, vectors), stubbedOnly(), tier);
  if (report.total === report.skipped) {
    console.error(`No implemented method ran for ${tier}. Implement a method in src/adapter.ts or choose another tier.`);
    process.exit(3);
  }

  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
  const skipped = new Set<string>();
  for (const r of report.results) {
    if (r.actual === 'skipped') skipped.add(r.category);
    else if (!r.ok) console.error(`[FAIL] ${r.id}: expected ${r.expected}, got ${r.actual}. ${r.detail ?? ''}`);
  }
  console.log(`${report.adapter}: ${report.passed} passed, ${report.failed} failed, ${report.skipped} skipped of ${report.total} selected`);
  if (skipped.size) console.log(`Subset only. Skipped categories: ${[...skipped].sort().join(', ')}`);
  console.log(`Report written to ${REPORT_PATH}`);
  process.exitCode = report.allMatched ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(`Harness error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
});
