// Shared by the standalone starter and the registry's independent rerun check.
// The caller supplies a trusted catalog, never the claimant's own manifest.
export const CLAIM_TYPE = 'kya-os-conformance-claim@v2';

// A local check can exclude credentials and private URL parameters. The
// reviewer still verifies public reachability and the registry identity.
export function isPublicHttpsUrl(value) {
  if (typeof value !== 'string' || !/^https:\/\/[^/\\?#@\s]+(?:\/[^\\?#\s]*)?$/.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch {
    return false;
  }
}

export function repositoryUrl(value) {
  if (typeof value !== 'string') return undefined;
  const https = value
    .replace(/^(?:git@github\.com:|(?:git\+)?ssh:\/\/git@github\.com(?::22)?\/)/i, 'https://github.com/')
    .replace(/^git\+https:\/\//, 'https://');
  if (!isPublicHttpsUrl(https)) return undefined;
  const url = new URL(https);
  if (url.pathname === '/') return undefined;
  if (url.hostname !== 'github.com') return https;
  if (!/^\/[\w.-]+\/[\w.-]+\/?$/.test(url.pathname)) return undefined;
  return https.replace(/(?:\.git)?\/?$/, '');
}

export function tierSuite(catalog, tier) {
  if (!['core', 'adversarial', 'all'].includes(tier)) {
    throw new Error('tier must be core, adversarial or all');
  }

  // DIF publishes hashes for Core and the entire suite. The additional cases
  // are the difference of those two pinned sets, so both hashes are needed.
  const counts = {
    core: catalog.coreVectorCount,
    adversarial: catalog.adversarialVectorCount,
    all: catalog.vectorCount,
  };
  return {
    package: '@kya-os/mcp',
    packageVersion: catalog.packageVersion ?? catalog.release.replace(/^v/, ''),
    suiteVersion: catalog.suiteVersion,
    vectorSetHash: tier === 'core' ? catalog.coreVectorSetHash : catalog.vectorSetHash,
    ...(tier === 'adversarial' ? { coreVectorSetHash: catalog.coreVectorSetHash } : {}),
    vectorCount: counts[tier],
  };
}

function validateResult(row, vector) {
  for (const key of ['category', 'description', 'expected']) {
    if (row[key] !== vector[key]) throw new Error(`${row.id}: ${key} disagrees with the pinned vector`);
  }
  if (row.detail !== undefined && typeof row.detail !== 'string') {
    throw new Error(`${row.id}: detail must be a string`);
  }
  if (row.actual === 'skipped') {
    if (row.ok !== false) throw new Error(`${row.id}: a skipped vector cannot pass`);
    return;
  }
  // The runner sets ok=false even on a matching decision if expectedReport
  // checks failed. Its summary rows don't contain the underlying adapter data.
  if (row.actual !== vector.expected || row.ok !== true) {
    throw new Error(`${row.id}: the outcome or required report failed to match`);
  }
}

/** Resolve a passing run to an exact set of whole categories within one tier. */
export function validateCoverage(report, catalog, { tier, scope } = {}) {
  if (typeof report?.adapter !== 'string' || !report.adapter.trim()) {
    throw new Error('report.adapter must be a non-empty string');
  }
  if (!Array.isArray(report.results) || report.results.length === 0) {
    throw new Error('report.results must be a non-empty array');
  }
  if (report.tier !== undefined) {
    if (tier !== undefined && tier !== report.tier) throw new Error('requested tier disagrees with report.tier');
    tier = report.tier;
  }
  // An unannotated DIF report can describe the complete normative suite.
  // Its length is only a hint. Every ID still has to match below.
  if (tier === undefined) tier = report.results.length === catalog.vectorCount ? 'all' : 'core';
  const suite = tierSuite(catalog, tier);
  const selected = catalog.vectors.filter((v) => tier === 'all' || v.tier === tier);
  const expected = new Map(selected.map((v) => [v.id, v]));
  if (expected.size !== suite.vectorCount || expected.size !== selected.length) {
    throw new Error('the tier catalog disagrees with its pinned count');
  }

  const seen = new Set();
  const ran = new Set();
  const skipped = new Set();
  for (const row of report.results) {
    const vector = expected.get(row?.id);
    if (!vector) throw new Error(`unknown vector ID for tier ${tier}: ${JSON.stringify(row?.id)}`);
    if (seen.has(row.id)) throw new Error(`duplicate vector ID: ${row.id}`);
    seen.add(row.id);
    validateResult(row, vector);
    if (row.actual === 'skipped') skipped.add(row.id);
    else ran.add(row.category);
  }
  if (ran.size === 0) throw new Error('no category was executed');
  const passed = seen.size - skipped.size;
  if (report.total !== seen.size || report.passed !== passed || report.failed !== 0 ||
      (report.skipped !== undefined ? report.skipped : 0) !== skipped.size || report.allMatched !== true) {
    throw new Error('report totals, skipped count or allMatched do not match the results');
  }

  // Checking every required ID stops one passing row per category from
  // looking complete. Entire unimplemented categories may be absent or skipped.
  for (const vector of selected) {
    if (ran.has(vector.category) && (!seen.has(vector.id) || skipped.has(vector.id))) {
      throw new Error(`incomplete category ${vector.category}: missing or skipped ${vector.id}`);
    }
  }
  const derived = passed === suite.vectorCount ? 'full' : 'subset';
  if (scope !== undefined && scope !== derived) {
    throw new Error(`scope must be ${derived} for ${passed} of ${suite.vectorCount} ${tier} vectors`);
  }
  return { tier, scope: derived, categories: [...ran].sort(), suite };
}
