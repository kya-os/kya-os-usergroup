// Keep the interactive guide reproducible offline. The generator checks the
// full upstream files and both hashes before producing this smaller catalog.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import * as vocab from "../lib/registry-enums.mjs";
import { renderBuildersJson } from "../../site/lib/data.mjs";
import { builderEntryErrors, directoryAnchor, listingIssueUrl, newEntryUrl, projectSlug } from "../lib/builder-entry.mjs";
import { sectionEntryBuilder } from "../../site/lib/entry-builder.mjs";
import { ENTRY_TEMPLATE, REPO_URL, SUITE, STARTER_URL } from "../../site/lib/constants.mjs";
import { catalog, commands } from "../../site/lib/suite.mjs";
import { coverageBreakdown, quickstart } from "../../site/lib/quickstart.mjs";
import { sectionDirectory } from "../../site/lib/sections.mjs";
import { guideHeader } from "../../site/lib/guide.mjs";
import { codeBlock } from "../../site/lib/highlight.mjs";
import { AUDIT_VERIFY_CLI, snippetText } from "../../site/lib/snippets.mjs";
import { signatureDemo } from "../../site/lib/home-sections.mjs";

test("the explorer and registry use the same reviewed DIF release", () => {
  const bytes = readFileSync(new URL("../../site/assets/vectors.json", import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), "de09ddac205ca500bd2e31a1b5aca577bc4220afe6100f19463c26816ef5c0e6");
  assert.equal(catalog.commit, "2aa9ea5974afd85b515e6593490ccaab7d56173f");
  assert.equal(catalog.suiteVersion, "1.18.0");
  assert.equal(catalog.referenceInclusiveCount, 691);
  assert.equal(STARTER_URL, "https://github.com/kya-os/kya-os-usergroup/tree/main/conformance/starter");
  assert.equal(SUITE.version, catalog.suiteVersion);
  assert.equal(SUITE.vectors, catalog.vectorCount);
  assert.equal(SUITE.coreVectorSetHash, catalog.coreVectorSetHash);
  assert.equal(SUITE.vectorSetHash, catalog.vectorSetHash);
  assert.ok(quickstart().includes(`Suite ${catalog.suiteVersion}`));
});

test("the vector definition stands apart from the current Core count", () => {
  const paragraphs = [...guideHeader().matchAll(/<p>(.*?)<\/p>/g)].map(([, text]) => text);
  assert.equal(paragraphs[0], "A vector is a test case with an expected result.");
  assert.ok(paragraphs[1].startsWith(`Start with ${catalog.coreVectorCount} Core cases`));
});

test("all normative cases have an ID, a decision, one tier and an exact source line", () => {
  const ids = new Set();
  for (const { id, tier, expected, file, line } of catalog.vectors) {
    assert.ok(id && !ids.has(id), id);
    ids.add(id);
    assert.match(tier, /^(core|adversarial)$/);
    assert.match(expected, /^(pass|fail)$/);
    assert.match(file, /^[a-z0-9-]+\.json$/);
    assert.ok(Number.isInteger(line) && line > 0);
  }
  const core = catalog.vectors.filter((v) => v.tier === "core");
  assert.equal(ids.size, 667);
  assert.equal(core.length, 86);
  assert.equal(core.filter((v) => v.expected === "fail").length, 51);
  assert.equal(core.filter((v) => v.category === "did-key-resolution").length, 3);
});

test("the default is Core and the terminal gives exactly one command per scope", () => {
  const html = quickstart();
  assert.match(html, /value="core"[^>]* checked/);
  assert.equal(commands.length, 3);
  for (const [flag, total] of [["core", 86], ["adversarial", 581], ["all", 667]]) {
    const command = commands.find((c) => c.id === `run-${flag}`);
    assert.ok(command.text.includes("--branch v1.29.0"));
    assert.ok(command.text.endsWith(`pnpm run conformance --tier ${flag}`));
    const panel = html.split(`id="cmd-${flag}"`)[1].split('<div id="cmd-')[0];
    assert.match(panel, /Expected <svg aria-hidden="true"/);
    assert.ok(panel.includes(`<strong>${total} passed</strong>, 0 failed`));
    assert.ok(panel.includes(`data-copy-target="${command.id}"`));
  }
});

test("the audit CLI highlights shell tokens and keeps plain text for copy", () => {
  const html = codeBlock(AUDIT_VERIFY_CLI);
  assert.match(html, /class="tok-cmd">kya-audit<\/span>/);
  assert.match(html, /class="tok-kw">--policy<\/span>/);
  assert.match(html, /class="tok-str">@kya-os\/mcp@/);
  assert.match(html, /class="tok-file">bundle\.json<\/span>/);
  assert.ok(html.includes(`hidden aria-hidden="true">${snippetText(AUDIT_VERIFY_CLI)}</pre>`));
});

test("only the first signature byte changes and the page ships no unmeasured verdict", () => {
  const html = signatureDemo();
  assert.doesNotMatch(html.split('<div class="plot">')[0], />[^<]*Ed25519/);
  assert.doesNotMatch(html, /data-valid=|Signature (in)?valid/);
  const signatures = catalog.samples.map(({ jws, publicKeyJwk, id }) => {
    const [header, payload, encoded] = jws.split(".");
    const sig = Buffer.from(encoded, "base64url");
    const key = createPublicKey({ key: publicKeyJwk, format: "jwk" });
    const vector = catalog.vectors.find((v) => v.id === id);
    assert.equal(vector.tier, "core");
    assert.equal(verify(null, Buffer.from(`${header}.${payload}`), key, sig), vector.expected === "pass");
    assert.ok(html.includes(`data-jws="${jws}" data-key="${publicKeyJwk.x}"`));
    return sig;
  });
  const [first, second] = catalog.samples;
  assert.deepEqual(first.publicKeyJwk, second.publicKeyJwk);
  assert.equal(first.jws.slice(0, first.jws.lastIndexOf(".")), second.jws.slice(0, second.jws.lastIndexOf(".")));
  assert.notEqual(signatures[0][0], signatures[1][0]);
  assert.deepEqual(signatures[0].subarray(1), signatures[1].subarray(1));
});

test("the topic links partition the full suite and distinguish optional reference checks", () => {
  const html = coverageBreakdown();
  const links = [...html.matchAll(/tier=all&amp;category=([\w-]+)#vectors">[^<]+<span>(\d+)<\/span>/g)];
  assert.equal(new Set(links.map(([, key]) => key)).size, 12);
  assert.equal(links.reduce((sum, [, , n]) => sum + Number(n), 0), catalog.vectorCount);
  for (const [, key, n] of links) assert.equal(Number(n), catalog.vectors.filter((v) => v.category === key).length);
  assert.match(html, /q=legacy#vectors/);
  assert.match(html, /--reference.*24 cases.*691/);
});

test("subset rows keep the scope visible and list categories and evidence on expansion", () => {
  const entry = {
    name: "Verifier", slug: "example-verifier", description: "Example", kind: "implementation",
    homepage: "https://example.org", listedAt: "2026-10-19",
    conformance: {
      level: "L3", scope: "subset", suiteVersion: "1.2.0", status: "in-verification",
      categories: ["signed-proof", "card-proof", "delegation-chain", "audit-integrity", "status-list",
        "did-key-resolution", "did-web-resolution", "entity-card", "negotiation"],
      evidenceUrl: "https://example.org/issues/1",
    },
  };
  const [summary, panel] = sectionDirectory([entry], null, new Map()).split("</summary>");
  assert.ok(summary.includes(`L3 subset, ${entry.conformance.categories.length} categories`));
  for (const category of entry.conformance.categories) {
    assert.ok(!summary.includes(category));
    assert.ok(panel.includes(`<li>${category}</li>`));
  }
  assert.ok(panel.includes(entry.conformance.evidenceUrl));
});

test("directory links preserve ordinary slugs and distinguish page controls", () => {
  assert.equal(directoryAnchor("kya-os-mcp"), "kya-os-mcp");
  for (const slug of ["submit", "build-entry", "entry-preview", "f-all", "verify-example"]) {
    const entry = { ...ENTRY_TEMPLATE, slug, name: slug };
    const html = sectionDirectory([entry], null, new Map());
    assert.ok(html.includes(`data-slug="${slug}" id="project:${slug}"`));
    assert.equal(directoryAnchor(slug), `project:${slug}`);
  }
});

test("a project with private source can use just a public homepage and no dependencies", () => {
  const schema = JSON.parse(readFileSync(new URL("../../registry/schema/builder.schema.json", import.meta.url)));
  const example = JSON.parse(readFileSync(new URL("../../registry/builders/example-builder.json", import.meta.url)));
  for (const template of [ENTRY_TEMPLATE, example]) {
    assert.deepEqual(Object.keys(template).sort(), [...schema.required].sort());
  }
  const html = sectionEntryBuilder([]);
  const choices = [...html.matchAll(/name="buildsOn" value="([^"]+)"/g)].map(([, id]) => id);
  assert.deepEqual(choices, ["kya-os-mcp", "kya-os-schema", "spec"]);
  assert.match(html, /verifier, choose Implementation/);
  assert.doesNotMatch(html, /name="buildsOn"[^>]* checked/);
  assert.ok(html.includes('id="entry-issue"'));
  assert.ok(html.includes('id="entry-download"'));
});

test("legacy specification values render once without rewriting registry data", () => {
  const entry = { ...ENTRY_TEMPLATE, listedAt: "2026-12-14" };
  const options = { filename: `${entry.slug}.json`, vocab, interopSlugs: new Set() };
  for (const values of [["spec"], ["kya-os"], ["kya-os", "spec"], ["spec", "kya-os"]]) {
    const buildsOn = ["kya-os-mcp", ...values, "kya-os-schema"];
    const listing = { ...entry, buildsOn: [...buildsOn] };
    assert.deepEqual(builderEntryErrors(listing, options), []);
    const html = sectionDirectory([listing], null, new Map());
    const facts = html.match(/<dt>Builds on<\/dt><dd>(.*?)<\/dd>/)?.[1];
    assert.equal(facts, "<span>KYA-OS MCP SDK</span>, <span>KYA-OS specification</span>, <span>JSON schemas</span>");
    assert.deepEqual(JSON.parse(renderBuildersJson([listing])).builders[0].buildsOn, buildsOn);
  }
  for (const buildsOn of [["spec", "spec"], ["kya-os-verifier"]]) {
    assert.ok(builderEntryErrors({ ...entry, buildsOn }, options).some(({ field }) => field === "buildsOn"));
  }
});

test("public issue drafts and the GitHub editor round-trip the same listing", () => {
  const name = "Verify Café & SDK";
  const slug = projectSlug(name);
  assert.equal(slug, "verify-cafe-sdk");
  assert.equal(projectSlug("x".repeat(55)).length, 40);
  const entry = { ...ENTRY_TEMPLATE, name, slug, description: 'A "test" with & and #', listedAt: "2026-12-14" };
  for (const data of [entry, { ...entry, buildsOn: ["spec"] }, { ...entry, buildsOn: ["kya-os", "spec"] }]) {
    const issue = new URL(listingIssueUrl(REPO_URL, data));
    const editor = new URL(newEntryUrl(REPO_URL, data));
    assert.equal(issue.pathname, "/kya-os/kya-os-usergroup/issues/new");
    assert.deepEqual(JSON.parse(issue.searchParams.get("body").split("\n\n")[1]), data);
    assert.equal(editor.searchParams.get("filename"), slug + ".json");
    assert.deepEqual(JSON.parse(editor.searchParams.get("value")), data);
  }
});
