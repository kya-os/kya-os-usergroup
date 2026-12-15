import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PIN } from "../../conformance/starter/scripts/pin.mjs";
import { releaseEvidence } from "../../site/lib/home.mjs";
import { catalog, source } from "../../site/lib/suite.mjs";
import { releaseCoverage, reportFile, validateReleaseCoverage } from "../release-coverage.mjs";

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
  const data = {
    [`git/commits/${merge.sha}`]: merge,
    [`git/commits/${head.sha}`]: head,
    "issues/12/comments?per_page=100": comments,
  };
  return { head, report, comments, get: (key) => data[key] };
}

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
