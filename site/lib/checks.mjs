/**
 * Standalone build checks, split from lib/assertions.mjs to keep both files
 * under the lib LOC cap: theme integrity and motion gating (on the emitted
 * stylesheets), copy parity (button vs source vs constant, prompts and code
 * snippets alike), the home hero's migration hook, the home page polish
 * (keyphrases, anchored path, banned vocabulary), and the
 * suite pin agreement across every committed copy of the pin. Same
 * philosophy as lib/assertions.mjs: read the finished bytes back, never
 * trust the renderers.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CONTEXT7_EXAMPLE_URL, PROMPTS, SUITE, LEGACY_SUITE } from "./constants.mjs";
import { directoryAnchor } from "../../scripts/lib/builder-entry.mjs";
import { esc } from "./html.mjs";
import { SNIPPETS, snippetById, snippetText } from "./snippets.mjs";

export function assertBuild(condition, message) {
  if (!condition) {
    console.error(`Render check FAILED: ${message}`);
    process.exit(1);
  }
}

/**
 * Theme integrity, on the stylesheets: the token layer must be closed and
 * dark-first with a complete light side - the dark :root block, the
 * OS-preference light branch (guarded so an explicit dark override wins),
 * and the :root[data-theme="light"] hook the toggle drives, with the two
 * light blocks token-for-token identical. Every var(--x) referenced must be
 * defined, every :root token must be used, and no raw hex may bypass the
 * token layer outside the token blocks.
 */
export function assertThemeIntegrity(sheets) {
  const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
  const tokens = stripComments(sheets["tokens.css"]);
  const combined = Object.values(sheets).map(stripComments).join("\n");
  assertBuild(tokens.includes("@media (prefers-color-scheme: light)"), "tokens.css: the light prefers-color-scheme branch is missing");
  assertBuild(tokens.includes(':root:not([data-theme="dark"])'), 'tokens.css: OS-light must yield to a data-theme="dark" override');
  assertBuild(tokens.includes(':root[data-theme="light"]'), 'tokens.css: the data-theme="light" hook is missing');

  const rootBlocks = [...tokens.matchAll(/:root[^{}]*\{([^{}]*)\}/g)].map((m) => m[1]);
  assertBuild(rootBlocks.length === 3, `tokens.css: expected exactly three token blocks (dark, OS-light, explicit light), found ${rootBlocks.length}`);
  const declarations = (body) => [...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(([, key, value]) => `${key}:${value.trim()}`).join(";");
  assertBuild(declarations(rootBlocks[1]) === declarations(rootBlocks[2]), "tokens.css: the OS-light and explicit-light token blocks drifted apart");

  const rootDefined = new Set(rootBlocks.flatMap((body) => [...body.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1])));
  const anyDefined = new Set([...combined.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  const referenced = new Set([...combined.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]));
  for (const token of referenced) {
    assertBuild(anyDefined.has(token), `stylesheets: var(${token}) is referenced but never defined`);
  }
  for (const token of rootDefined) {
    assertBuild(referenced.has(token), `tokens.css: token ${token} is defined but never used`);
  }
  const outsideTokens = combined.replace(/:root[^{}]*\{[^{}]*\}/g, "");
  const rawHex = outsideTokens.match(/#[0-9a-fA-F]{3,8}\b/);
  assertBuild(rawHex === null, `stylesheets: raw color ${rawHex?.[0]} bypasses the token layer (use var())`);
}

/**
 * Choreography safety, on the stylesheets: any hidden initial state
 * (opacity:0 or visibility:hidden) must be gated under an html.js-anim
 * selector - EVERY selector of the rule's list, overlay rules included - so
 * no JS, blocked JS, or reduced motion always yields a fully visible page.
 * Keyframe frames are exempt (they apply only mid-animation, never as an
 * initial state), and the gated motion rules must actually be present
 * (never vacuous).
 */
export function assertAnimGating(sheets) {
  const styles = Object.values(sheets).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const rule of styles.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const hidden = /opacity:\s*0[;}\s]|opacity:\s*0$|visibility:\s*hidden/.test(rule[2]);
    if (!hidden) continue;
    for (const selector of rule[1].split(",")) {
      const sel = selector.trim();
      if (/^(from|to|[\d.]+%(\s*,\s*[\d.]+%)*)$/.test(sel)) continue;
      assertBuild(
        sel.includes("html.js-anim"),
        `stylesheets: hidden initial state "${sel}" is not gated under html.js-anim`,
      );
    }
  }
  assertBuild(styles.includes("html.js-anim"), "stylesheets: the html.js-anim motion CSS is missing");
}

/**
 * Copy parity, per page: every copy button must name a source element on
 * the same page that carries exactly the bytes of the prompt (lib/
 * constants.mjs PROMPTS, via the <details> fallback <pre>) or the snippet
 * (lib/snippets.mjs, via the raw <pre>) it copies; every visible snippet
 * block (data-snippet - highlighting can restyle the code, never change it)
 * must reconstruct to the same bytes once its spans are stripped; every
 * button ships hidden (no JS, no dead button); and every prompt and snippet
 * defined must render somewhere - so the button, the fallback, and the
 * constant can never disagree.
 */
const unescapeHtml = (text) =>
  text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"');

function visibleSnippetText(block) {
  // Split on line spans first (token spans nest inside them), then strip
  // every remaining tag per line - reconstruction beats fragile pairing. A
  // plain block (no line spans) is one line of stripped text.
  const lines = block.includes('<span class="cl') ? block.split(/<span class="cl(?: hl)?">/).slice(1) : [block];
  return unescapeHtml(lines.map((chunk) => chunk.replace(/<[^>]+>/g, "")).join("\n"));
}

const VERIFY_COMMAND = /^curl -s (https:\/\/builders\.kya-os\.org\/credentials\/[0-9a-f]{32}\.json) \| node scripts\/verify-credential\.mjs -$/;

export function assertCopyParity(pages) {
  const seen = new Set();
  const hiddenButton = (html, target) =>
    new RegExp(`<button[^>]*data-copy-target="${target}"[^>]*\\bhidden\\b`).test(html) ||
    new RegExp(`<button[^>]*\\bhidden\\b[^>]*data-copy-target="${target}"`).test(html);
  for (const [name, html] of Object.entries(pages)) {
    for (const [, id] of html.matchAll(/data-snippet="([^"]+)"/g)) {
      const snippet = snippetById(id);
      assertBuild(snippet !== undefined, `${name}: visible block names unknown snippet "${id}"`);
      const block = html.match(new RegExp(`<(\\w+)[^>]*data-snippet="${id}"[^>]*>([\\s\\S]*?)</\\1>`))?.[2];
      assertBuild(block !== undefined, `${name}: the visible "${id}" block is malformed`);
      assertBuild(visibleSnippetText(block) === snippetText(snippet), `${name}: the visible "${id}" block drifted from lib/snippets.mjs`);
      seen.add(id);
    }
    for (const [, target] of html.matchAll(/<button[^>]*data-copy-target="([^"]+)"[^>]*>/g)) {
      // A directory row's verify command: the source must be exactly the
      // command for a committed credential URL, and the page must link that
      // same credential - the button can only ever copy the real check.
      if (target.startsWith("verify-")) {
        const source = html.match(new RegExp(`<pre class="pcmd" id="${target}">([\\s\\S]*?)</pre>`))?.[1];
        assertBuild(source !== undefined, `${name}: copy button "${target}" has no source <pre>`);
        const url = source.match(VERIFY_COMMAND)?.[1];
        assertBuild(url !== undefined, `${name}: the "${target}" source is not a verify command for a credential URL`);
        assertBuild(html.includes(`<a href="${url}">credential -&gt;</a>`), `${name}: "${target}" verifies ${url}, which the page does not link`);
        assertBuild(hiddenButton(html, target), `${name}: the "${target}" copy button must ship hidden (no JS, no dead button)`);
        continue;
      }
      const prompt = PROMPTS.find((p) => p.id === target);
      const snippet = snippetById(target);
      assertBuild(prompt !== undefined || snippet !== undefined, `${name}: copy button targets unknown source "${target}"`);
      const source = html.match(new RegExp(`<pre id="${target}"[^>]*>([\\s\\S]*?)</pre>`))?.[1];
      assertBuild(source !== undefined, `${name}: copy button "${target}" has no source <pre>`);
      assertBuild(
        source === esc(prompt ? prompt.text : snippetText(snippet)),
        `${name}: the "${target}" source text drifted from what the button is meant to copy`,
      );
      assertBuild(hiddenButton(html, target), `${name}: the "${target}" copy button must ship hidden (no JS, no dead button)`);
      seen.add(target);
    }
  }
  for (const { id } of [...PROMPTS, ...SNIPPETS]) {
    assertBuild(seen.has(id), `prompt or snippet "${id}" is defined but rendered on no page`);
  }
}

/** The migration example is kept in the optional MCP disclosure. */
export function assertMigrateHook(landingHtml) {
  const hero = landingHtml.match(/<details class="fold" id="integrate">([\s\S]*?)<\/details>/)?.[1] ?? "";
  for (const id of ["migrate-before", "migrate-code"]) {
    assertBuild(hero.includes(`data-snippet="${id}"`), `the migration example must carry the "${id}" block`);
  }
  const after = landingHtml.match(/<pre id="migrate-code"[^>]*>([\s\S]*?)<\/pre>/)?.[1] ?? "";
  for (const symbol of ["withKyaOs", "NodeCryptoProvider"]) {
    assertBuild(after.includes(symbol), `the migration example After snippet lost "${symbol}" - README parity drifted`);
  }
  assertBuild(landingHtml.includes(`href="${CONTEXT7_EXAMPLE_URL}"`), "the migration example must link the context7 example migrated with exactly two lines");
}

export const BANNED_COPY = /\b(certified|certifies|pinky|edge|live|compliance framework|trust matrix|validation engine|generate your badge|immediately|gRPC)\b/i;

export function assertHomePolish(pages) {
  const landing = pages["index.html"];
  assertBuild(landing.includes(`href="#quickstart">Run ${SUITE.coreVectorCount} Core tests`), "Core action must match the pinned count");
  assertBuild(landing.includes('href="/conformance/#adapter">Test your own verifier'), "missing verifier guide action");
  assertBuild(landing.includes('<a href="/verify/">anyone can verify</a>'), "the homepage audit trail must link to the audit verifier");
  for (const href of ["#quickstart", "/conformance/#vectors", "/conformance/#adapter", "/conformance/#how-verification-works"]) {
    assertBuild(landing.includes(`href="${href}"`), `missing onboarding link ${href}`);
  }
  // Check both pages and links from the directory, including tier queries.
  for (const from of ["index.html", "conformance/index.html", "builders/index.html"]) {
    for (const [, page, id] of pages[from].matchAll(/href="(?:\/([a-z-]+)\/)?(?:\?[^"]*)?#([^"]+)"/g)) {
      const destination = page ? `${page}/index.html` : from;
      assertBuild(pages[destination]?.includes(`id="${id}"`), `${from}: missing target ${destination}#${id}`);
    }
  }
  const banned = landing.match(BANNED_COPY);
  assertBuild(banned === null, `banned home vocabulary "${banned?.[0]}" leaked into dist/index.html`);
}

/**
 * The ladder readout on the home stats strip: the per-rung counts must be
 * the live registry numbers, recomputed here from the shaped entries - never
 * through the renderer's own math.
 */
export function assertLadderReadout(landingHtml, rendered, verdicts) {
  const inVerification = rendered.filter((entry) => entry.conformance?.status === "in-verification").length;
  const verified = rendered.filter((entry) => verdicts.get(entry.slug)?.state === "verified").length;
  assertBuild(
    landingHtml.includes(`<b>${inVerification}</b> in verification, <b>${verified}</b> verified`),
    `the home stats strip must show the live per-rung counts (${inVerification} in verification, ${verified} verified)`,
  );
}

/**
 * Probe honesty, on the finished page bytes: "enforcement verified" appears
 * EXACTLY once per enforcing probe result, only on the builders page, and
 * nowhere else on the site - enforcement language never renders without
 * probe data behind it. Every probed service row must carry its classified
 * fact (the provenance panel's "Live probe" entry) dated with the committed probedAt (expected strings reconstructed
 * inline, never through the renderer), and the "deployed <version>"
 * provenance display renders exactly when the probe reported a version AND
 * the entry carries a claim.
 */
export function assertProbeHonesty(pages, rendered, probes) {
  const results = probes?.results ?? {};
  const probed = rendered.filter((entry) => (entry.kind === "service" || entry.kind === "implementation") && entry.probeUrl !== undefined && results[entry.slug] !== undefined);
  const enforcing = probed.filter((entry) => results[entry.slug].status === "enforcing").length;
  for (const [name, html] of Object.entries(pages)) {
    const count = (html.match(/enforcement verified/g) ?? []).length;
    const allowed = name === "builders/index.html" ? enforcing : 0;
    assertBuild(
      count === allowed,
      `${name}: "enforcement verified" appears ${count} times, expected ${allowed} - the phrase renders only with an enforcing probe result behind it`,
    );
  }
  const buildersHtml = pages["builders/index.html"];
  const expectedLines = {
    enforcing: `<dt>Live probe</dt><dd class="dprobe tone-signal">enforcement verified, checked ${probes?.probedAt}</dd>`,
    open: `<dt>Live probe</dt><dd class="dprobe">open (no proof required), checked ${probes?.probedAt}</dd>`,
    unreachable: `<dt>Live probe</dt><dd class="dprobe tone-faint">unreachable, checked ${probes?.probedAt}</dd>`,
  };
  for (const entry of probed) {
    const probe = results[entry.slug];
    assertBuild(
      buildersHtml.includes(expectedLines[probe.status]),
      `the probe line for "${entry.slug}" must render its classified status ("${probe.status}") dated ${probes.probedAt}`,
    );
    if (probe.provenanceVersion !== undefined && entry.conformance !== undefined) {
      assertBuild(
        buildersHtml.includes(`<dt>Deployed</dt><dd class="dprov">${esc(probe.provenanceVersion)}</dd>`),
        `"${entry.slug}" must render its probed deployment version (${probe.provenanceVersion}) beside its claim`,
      );
    }
  }
  const deployedCount = (buildersHtml.match(/<dt>Deployed<\/dt>/g) ?? []).length;
  const expectedDeployed = probed.filter(
    (entry) => results[entry.slug].provenanceVersion !== undefined && entry.conformance !== undefined,
  ).length;
  assertBuild(
    deployedCount === expectedDeployed,
    `"deployed" renders ${deployedCount} times on the builders page, expected ${expectedDeployed} - the provenance display never renders without probe data`,
  );
}

/**
 * Profile rows, per directory row. (The badge embed line and the founding-builder tag was retired by owner direction; its
 * absence is asserted so it cannot quietly return without a decision.)
 */
export function assertFoundingCohort(buildersHtml, rendered) {
  for (const entry of rendered) {
    const start = buildersHtml.indexOf(`id="${directoryAnchor(entry.slug)}"`);
    assertBuild(start !== -1, `no directory row found for "${entry.slug}"`);
    const row = buildersHtml.slice(start, buildersHtml.indexOf("</details>", start));
  }
  assertBuild(!buildersHtml.includes("founding builder"), "the retired founding-builder tag rendered");
}

/**
 * Suite pin agreement: the suite pin (version, vector count, vector-set
 * hash) is committed in several places that deliberately cannot import each
 * other - the starter must stay standalone-copyable and the badge worker's
 * fixture mint never imports site/ code. The build is the one place that
 * sees them all, so it reads every OTHER copy as bytes and asserts agreement
 * with SUITE in lib/constants.mjs; a drifted copy fails the build naming its
 * file.
 */
export function assertSuitePinAgreement(repoRoot) {
  const read = (path) => readFileSync(join(repoRoot, path), "utf8");

  const catalog = JSON.parse(read("site/assets/vectors.json"));
  for (const key of ["commit", "suiteVersion", "vectorCount", "coreVectorCount", "adversarialVectorCount", "vectorSetHash", "coreVectorSetHash"]) {
    assertBuild(catalog[key] === SUITE[key], `Starter pin differs from explorer: ${key}`);
  }
  assertBuild(catalog.release === SUITE.ref && SUITE.ref === `v${SUITE.packageVersion}`, "starter release and explorer disagree");
  const schema = JSON.parse(read("registry/schema/builder.schema.json"));
  assertBuild(schema.$defs.tierVersion.const === SUITE.version, "registry must recognize the current tiered version");
  for (const tier of ["core", "adversarial", "all"]) {
    const rows = catalog.vectors.filter((v) => tier === "all" || v.tier === tier);
    const categories = [...new Set(rows.map((v) => v.category))].sort();
    const rule = schema.$defs[`tier-${tier}`];
    assertBuild(JSON.stringify(rule.items.enum) === JSON.stringify(categories) && rule.maxItems === categories.length - 1,
      `registry category list differs from the ${tier} tier`);
    if (tier === "all") assertBuild(categories.length === SUITE.categories, "incorrect category count");
  }
  for (const path of ["conformance/README.md", "conformance/starter/README.md"]) {
    assertBuild(read(path).includes(SUITE.coreVectorSetHash), `${path}: Core hash differs from starter`);
  }

  const programReadme = "conformance/README.md";
  assertBuild(read(programReadme).includes(SUITE.vectorSetHash), `${programReadme}: the vector-set hash does not match SUITE.vectorSetHash`);
  assertBuild(
    read(programReadme).includes(`suite \`${SUITE.version}\`, ${SUITE.vectors} vectors`),
    `${programReadme}: the suite version / vector count line does not match SUITE (${SUITE.version}, ${SUITE.vectors} vectors)`,
  );

  const starterReadme = "conformance/starter/README.md";
  assertBuild(read(starterReadme).includes(SUITE.vectorSetHash), `${starterReadme}: the vector-set hash does not match SUITE.vectorSetHash`);
  assertBuild(
    read(starterReadme).includes(`(${SUITE.vectors} vectors)`),
    `${starterReadme}: the vector count does not match SUITE.vectors (${SUITE.vectors})`,
  );

  const mintPath = "workers/badge/fixtures/mint.mjs";
  const mint = read(mintPath);
  assertBuild(mint.includes(`suiteVersion: "${LEGACY_SUITE.version}"`), `${mintPath}: legacy suite version changed (${LEGACY_SUITE.version})`);
  assertBuild(mint.includes(`vectorSetHash: "${LEGACY_SUITE.vectorSetHash}"`), `${mintPath}: legacy hash changed`);
}


/** House style: plain dashes only. An em dash anywhere in a rendered page fails the build. */
export function assertNoEmDashes(pages) {
  for (const [name, html] of Object.entries(pages)) {
    const at = html.indexOf("\u2014");
    assertBuild(at === -1, `an em dash reached ${name} near: ${html.slice(Math.max(0, at - 40), at + 40).replace(/\s+/g, " ")}`);
  }
}
