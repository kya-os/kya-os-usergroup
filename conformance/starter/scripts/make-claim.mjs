#!/usr/bin/env node
/**
 * Generate claim.json (kya-os-conformance-claim@v2) from:
 *   - report.json           the harness output (TS runner or your own harness,
 *                           matching examples/report.contract.md exactly)
 *   - suite/manifest.json   what fetch-suite pinned and hash-verified
 *   - package.json          implementation name/version (override with flags)
 *   - git                   HEAD commit + clean-tree check + origin URL
 *
 * The conformance program attests exactly the bytes it re-runs at your pinned
 * commit, so this script REFUSES to emit a claim that could not be honestly
 * re-run: a failing or malformed report, a dirty working tree, a full-scope
 * claim missing any selected ID, a partial category, or placeholder metadata.
 *
 * Usage:
 *   node scripts/make-claim.mjs --subject https://example.com --level L2
 *   node scripts/make-claim.mjs --subject https://example.com --level L3 --tier adversarial --scope subset
 *
 * Flags (env fallbacks in parentheses):
 *   --subject (CLAIM_SUBJECT)  HTTPS homepage or repo URL from the registry entry  [required]
 *   --level   (CLAIM_LEVEL)    L1 | L2 | L3, per CONFORMANCE.md                     [required]
 *   --tier    (CLAIM_TIER)     core | adversarial | all, must agree with report.tier
 *   --scope   (CLAIM_SCOPE)    full | subset; default: derived from the report
 *   --name / --version / --repo  override implementation metadata
 *   --report / --out             paths (default report.json / claim.json)
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CLAIM_TYPE, isPublicHttpsUrl, repositoryUrl, validateCoverage } from './coverage.mjs';
import { verifySuite } from './verify-suite.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = ['L1', 'L2', 'L3'];
const PLACEHOLDER_NAME = 'kya-os-conformance-starter';

function refuse(message) {
  console.error(`refusing to emit a claim: ${message}`);
  process.exit(1);
}

function readJson(path, hint) {
  if (!existsSync(path)) refuse(`${path} not found. ${hint}`);
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    refuse(`${path} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

function resolveRepoUrl(flagValue, pkg) {
  if (flagValue !== undefined) return flagValue;
  try {
    return git(['remote', 'get-url', 'origin']);
  } catch {
    // No origin remote; fall through to package.json.
  }
  const repository = pkg.repository;
  if (typeof repository === 'string' && repository.length > 0) return repository;
  if (typeof repository?.url === 'string' && repository.url.length > 0) return repository.url;
  return undefined;
}

const DEFAULT_CLAIM = join(ROOT, 'claim.json');
let args;
try {
  args = parseArgs({
    options: {
      subject: { type: 'string' },
      level: { type: 'string' },
      tier: { type: 'string' },
      scope: { type: 'string' },
      name: { type: 'string' },
      version: { type: 'string' },
      repo: { type: 'string' },
      report: { type: 'string', default: 'report.json' },
      out: { type: 'string', default: 'claim.json' },
    },
  }).values;
} catch (error) {
  // A malformed path option may point at an input file. Leave it untouched.
  if (!process.argv.slice(2).some((arg) => /^--(out|report)(=|$)/.test(arg))) {
    rmSync(DEFAULT_CLAIM, { force: true });
  }
  refuse(error.message);
}

// The default claim is generated and ignored by git. An old success must
// not survive a failed attempt. Never unlink a supplied report or custom file.
const reportPath = resolve(ROOT, args.report);
const outPath = resolve(ROOT, args.out);
if (existsSync(reportPath) && existsSync(outPath)) {
  const input = statSync(reportPath);
  const output = statSync(outPath);
  if (input.dev === output.dev && input.ino === output.ino) refuse('--report and --out must name different files');
}
if (outPath === DEFAULT_CLAIM) rmSync(DEFAULT_CLAIM, { force: true });

const subject = args.subject ?? process.env.CLAIM_SUBJECT;
const level = args.level ?? process.env.CLAIM_LEVEL;
// GitHub Actions renders unset vars as empty strings; empty means unset here.
const envTier = process.env.CLAIM_TIER || undefined;
if (args.tier !== undefined && envTier !== undefined && envTier !== args.tier) {
  refuse('--tier disagrees with CLAIM_TIER');
}

if (!isPublicHttpsUrl(subject)) {
  refuse('--subject must match the registry homepage or repo, a public HTTPS URL without credentials, query or fragment');
}
if (!level) refuse('missing --level (L1 | L2 | L3, per CONFORMANCE.md)');
if (!LEVELS.includes(level)) refuse(`level must be one of ${LEVELS.join(' | ')}, got: ${level}`);

const report = readJson(reportPath, 'Run the harness first (`npm run conformance`, or your own harness emitting the report contract).');
const pkg = readJson(join(ROOT, 'package.json'), 'This script must run inside the starter repo.');

// The fetched suite is ignored by git. Recheck it before trusting its IDs
// or selecting the hashes that the independent reviewer will reproduce.
let coverage;
try {
  const { manifest, vectors } = verifySuite(ROOT);
  coverage = validateCoverage(report, { ...manifest, vectors }, {
    tier: args.tier ?? envTier,
    scope: args.scope ?? (process.env.CLAIM_SCOPE || undefined),
  });
} catch (error) {
  refuse(error.message);
}

const name = args.name ?? pkg.name;
const version = args.version ?? pkg.version;
if (typeof name !== 'string' || !name.trim() || name.length > 80 ||
    typeof version !== 'string' || !version.trim() || version.length > 64) {
  refuse('provide a name of 1-80 characters and a version of 1-64 characters in package.json or via --name and --version');
}
if (name === PLACEHOLDER_NAME) {
  refuse(
    `package.json name is still the template placeholder "${PLACEHOLDER_NAME}". ` +
      'Set it to your implementation name (or pass --name).',
  );
}

const repoUrl = repositoryUrl(resolveRepoUrl(args.repo, pkg));
if (!repoUrl) {
  refuse('pass --repo with a public HTTPS repository URL without credentials, query or fragment');
}

let gitCommit;
try {
  gitCommit = git(['rev-parse', 'HEAD']);
} catch {
  refuse('not a git repository (or no commits). The claim pins the exact commit the program re-runs.');
}
const dirty = git(['status', '--porcelain']);
if (dirty.length > 0) {
  refuse(
    'the working tree is dirty. The claim attests the bytes at gitCommit; commit your changes first.\n' +
      dirty,
  );
}

const claim = {
  claim: CLAIM_TYPE,
  subject,
  implementation: {
    name,
    version,
    repo: repoUrl,
    digest: { gitCommit },
  },
  level,
  ...coverage,
  report,
  ranAt: new Date().toISOString(),
};

writeFileSync(outPath, `${JSON.stringify(claim, null, 2)}\n`);

const { tier, scope, categories, suite } = coverage;
console.log(`Wrote ${outPath}`);
console.log(`  claim:      ${claim.claim}`);
console.log(`  subject:    ${claim.subject}`);
console.log(`  impl:       ${name}@${version} (${repoUrl} @ ${gitCommit.slice(0, 12)})`);
console.log(`  level:      ${level}   tier: ${tier}   scope: ${scope}`);
console.log(`  categories: ${categories.join(', ')}`);
console.log(`  suite:      ${suite.package}@${suite.packageVersion} ${suite.vectorSetHash}`);
if (suite.coreVectorSetHash) console.log(`  minus Core: ${suite.coreVectorSetHash}`);
console.log(`  report:     ${report.passed}/${suite.vectorCount} selected vectors matched (adapter: ${report.adapter})`);
console.log('');
console.log('Next: open the conformance submission issue on kya-os/kya-os-usergroup and attach claim.json.');
console.log('Remember: the program attests only what it re-runs at your pinned commit; a subset claim is labeled a subset.');
