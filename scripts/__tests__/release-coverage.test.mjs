import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PIN } from "../../conformance/starter/scripts/pin.mjs";
import { releaseEvidence } from "../../site/lib/home.mjs";
import { catalog, source } from "../../site/lib/suite.mjs";
import { releaseCoverage, reportFile, UpstreamUnavailable, validateReleaseCoverage } from "../release-coverage.mjs";

function fixture() {
  const head = { sha: "a".repeat(40), tree: { sha: "b".repeat(40) }, committer: { date: "2026-01-01T10:00:00Z" } };
  const merge = {
    sha: PIN.commit, tree: { ...head.tree }, message: "Merge pull request #12 from org/release",
    parents: [{}, { sha: head.sha }], committer: { date: "2026-01-01T12:00:00Z" },
  };
  const report = {
    id: 123, user: { login: "github-actions[bot]", type: "Bot" }, updated_at: "2026-01-01T11:00:00Z",
    body: [
      "## Coverage Report", "", "| **Statements** | 91.20% | ±0 |", "| **Functions** | 92.50% | ±0 |",
      "| **Lines** | 96.80% | ▲0.10% |", "", "- **Tests**: 100 passed (102 total across 12 files)",
    ].join("\n"),
  };
  const comments = [{ ...report, user: { login: "visitor" } }, report];
  const pages = [comments];
  async function get(url) {
    const root = `https://api.github.com/repos/${PIN.repo}`;
    if (url === `${root}/git/commits/${merge.sha}`) return Response.json(merge);
    if (url === `${root}/git/commits/${head.sha}`) return Response.json(head);
    const page = Number(new URL(url).searchParams.get("page"));
    assert.equal(url, `${root}/issues/12/comments?per_page=100&page=${page}`);
    const headers = page < pages.length ? { link: '<https://example.org/>; rel="next"' } : {};
    return Response.json(pages[page - 1], { headers });
  }
  return { head, report, comments, pages, get };
}

test("a later page can supply the report or reveal a duplicate", async () => {
  const { get, pages, comments, report } = fixture();
  comments.pop();
  pages.push([], [report]);
  assert.equal((await releaseCoverage(get)).lines, 96.8);
  comments.push(report);
  await assert.rejects(releaseCoverage(get), /Expected one release coverage report/);
});

test("rate limits are temporary, ordinary access refusals are errors", async () => {
  const fail = (status, headers, body = "") => releaseCoverage(async () => new Response(body, { status, headers }));
  await assert.rejects(fail(403, { "Retry-After": "60" }), UpstreamUnavailable);
  await assert.rejects(fail(403, { "x-ratelimit-remaining": "0" }), UpstreamUnavailable);
  await assert.rejects(fail(403, {}, "You have exceeded a secondary rate limit."), UpstreamUnavailable);
  await assert.rejects(fail(429), UpstreamUnavailable);
  await assert.rejects(fail(503), UpstreamUnavailable);
  await assert.rejects(fail(403, {}, "Forbidden"), /Coverage lookup failed/);
  await assert.rejects(fail(404), /Coverage lookup failed/);
});

test("line coverage comes from the release bot, independently of other metrics and deltas", async () => {
  const { get } = fixture();
  assert.deepEqual(await releaseCoverage(get), { commit: PIN.commit, pull: 12, comment: 123, lines: 96.8 });
});

test("no stale, ambiguous or failed run can supply line coverage", async () => {
  for (const mutate of [
    ({ head }) => { head.tree.sha = "c".repeat(40); },
    ({ comments }) => { comments.pop(); },
    ({ comments, report }) => { comments.push(report); },
    ({ report }) => { report.updated_at = "2026-01-01T09:59:59Z"; },
    ({ report }) => { report.updated_at = "2026-01-01T12:00:01Z"; },
    ({ report }) => { report.body = report.body.replace("100 passed", "99 passed, 1 failed"); },
    ({ report }) => { report.body = report.body.replace("Lines", "Branches"); },
    ({ report }) => { report.body = report.body.replace("96.80%", "100.01%"); },
  ]) {
    const data = fixture();
    mutate(data);
    await assert.rejects(releaseCoverage(data.get), assert.AssertionError);
  }
});

test("the evidence row links all three sources at the quickstart release", () => {
  const report = JSON.parse(readFileSync(reportFile, "utf8"));
  const html = releaseEvidence();
  assert.equal(report.commit, catalog.commit);
  assert.ok(html.includes(`<strong>${catalog.vectors.length}</strong> conformance tests`));
  assert.ok(html.includes('href="/conformance/?tier=all#vectors"'));
  assert.ok(html.includes(`<strong>${report.lines.toFixed(2)}%</strong> line coverage`));
  assert.ok(html.includes(`@kya-os/mcp ${catalog.release}`));
  assert.ok(html.includes(`/pull/${report.pull}#issuecomment-${report.comment}`));
  assert.ok(html.includes(`href="${source}/conformance/verify.py"`));
  for (const change of [{ commit: "old" }, { lines: null }, { comment: "bad" }, { pull: -1 }]) {
    assert.throws(() => validateReleaseCoverage({ ...report, ...change }));
  }
});
