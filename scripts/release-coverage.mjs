// The MCP release workflow publishes coverage in a bot comment on the
// release PR. Refresh it alongside the vectors, never in a visitor's browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PIN } from "../conformance/starter/scripts/pin.mjs";

export const reportFile = new URL("../site/assets/release-coverage.json", import.meta.url);

export class UpstreamUnavailable extends Error {}

async function github(path, request) {
  const headers = { accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await request(`https://api.github.com/repos/${PIN.repo}/${path}`, {
    headers, redirect: "error", signal: AbortSignal.timeout(20_000),
  }).catch((error) => { throw new UpstreamUnavailable(error.message); });
  const limited = response.status === 403 && (
    response.headers.has("retry-after") || response.headers.get("x-ratelimit-remaining") === "0" ||
    /secondary rate limit|API rate limit exceeded/i.test(await response.text())
  );
  if (response.status >= 500 || response.status === 429 || limited) {
    throw new UpstreamUnavailable(`GitHub returned HTTP ${response.status}`);
  }
  if (!response.ok) throw new Error(`Coverage lookup failed for ${path} (HTTP ${response.status})`);
  return response;
}

async function coverageReports(pull, request) {
  const reports = [];
  // Follow page order on the same repository endpoint. Never forward the
  // workflow token to an arbitrary URL supplied in a Link header.
  for (let page = 1; ; page++) {
    const response = await github(`issues/${pull}/comments?per_page=100&page=${page}`, request);
    const comments = await response.json();
    reports.push(...comments.filter(({ user, body }) =>
      user?.login === "github-actions[bot]" && user.type === "Bot" && body?.startsWith("## Coverage Report\n")));
    if (!response.headers.get("link")?.includes('rel="next"')) return reports;
  }
}

export async function releaseCoverage(request = fetch) {
  const commit = async (sha) => (await github(`git/commits/${sha}`, request)).json();
  const merge = await commit(PIN.commit);
  const pull = Number(/^Merge pull request #(\d+) from /.exec(merge.message)?.[1]);
  assert(merge.sha === PIN.commit && pull > 0 && merge.parents.length === 2, "Expected the release PR merge");
  const headSha = merge.parents[1].sha;
  assert.match(headSha, /^[a-f0-9]{40}$/);
  const [head, reports] = await Promise.all([commit(headSha), coverageReports(pull, request)]);
  // Only show a report for the same source tree as the pinned release.
  assert(head.sha === headSha && head.tree.sha && head.tree.sha === merge.tree.sha, "Release differs from PR head");
  assert.equal(reports.length, 1, "Expected one release coverage report");
  const { id, body, updated_at } = reports[0];
  const time = Date.parse(updated_at);
  assert(time >= Date.parse(head.committer.date) && time <= Date.parse(merge.committer.date),
    "Coverage report outside the release PR head's lifetime");
  assert.match(body, /^- \*\*Tests\*\*: [1-9]\d* passed \(\d+ total across \d+ files\)$/m, "Missing or failing tests");
  const rows = [...body.matchAll(/^\| \*\*Lines\*\* \| (\d{1,3}\.\d{2})% \|/gm)];
  assert.equal(rows.length, 1, "Expected one line coverage metric");
  return validateReleaseCoverage({ commit: PIN.commit, pull, comment: id, lines: Number(rows[0][1]) });
}

export function validateReleaseCoverage(report) {
  assert.equal(report.commit, PIN.commit, "Regenerate line coverage for the pinned release");
  assert([report.pull, report.comment].every((n) => Number.isSafeInteger(n) && n > 0), "Invalid coverage source");
  assert(Number.isFinite(report.lines) && report.lines >= 0 && report.lines <= 100, "Invalid line coverage");
  return report;
}

// Daily check. Never silently carry an edited or deleted report forward.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const saved = JSON.parse(readFileSync(reportFile, "utf8"));
  try {
    assert.deepEqual(await releaseCoverage(), saved, "Release coverage changed. Regenerate the vector index.");
    console.log(`${PIN.package}@${PIN.packageVersion} line coverage matches the release report.`);
  } catch (error) {
    if (!(error instanceof UpstreamUnavailable) || !process.env.GITHUB_ACTIONS) throw error;
    console.warn("::warning::GitHub unavailable. Could not check the release coverage report today.");
  }
}
