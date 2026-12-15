/**
 * Page bodies for the builders directory page (the home page lives in
 * lib/home.mjs), translated from the Builders Site design handoff
 * artboards. Every renderer
 * is a pure function of the shaped registry data from lib/data.mjs; markup
 * primitives come from lib/html.mjs; waveforms are computed at build time by
 * lib/waveform.mjs.
 *
 * The directory's type filter and expandable rows are CSS-only translations
 * of the prototype's React state: hidden radio inputs + sibling selectors
 * drive the filter, and native <details> rows carry the expansion - both
 * fully functional without JavaScript.
 */
import { DEMO_MCP_URL, PLAYGROUND_URL, REVOKED_TREE_URL } from "./constants.mjs";
import { CLAIM_WAVE, claimWaveSeed, directoryAnchor, tierLabel } from "../../scripts/lib/builder-entry.mjs";
import { conformanceLabel, conformanceLevelUrl, directorySorted, projectDependencies } from "./data.mjs";
import { conformanceStatusChip, esc } from "./html.mjs";
import { KINDS } from "../../scripts/lib/registry-enums.mjs";
import { flatWaveSvg, waveformSvg } from "./waveform.mjs";

// Project type descriptions shown under the directory filters.
const TYPE_DEFS = {
  all: "",
  implementation: "implementation - an SDK, library or independent verifier",
  service: "service - something hosted that you can point at today",
  integration: "integration - a product that uses KYA-OS inside",
  marketplace: "marketplace - a directory or store that lists KYA-OS agents",
  template: "template - a starting point to fork",
  example: "example - a working demonstration to learn from",
};

// The honest per-state conformance line for the expanded row, keyed on the
// DISPLAY state: the entry status refined by the build's credential verdict
// (a suspension bit renders a verified entry as suspended).
const CONF_TEXT = {
  "in-verification": "The program is independently checking this claim against the listed suite version.",
  verified:
    "The program repeated this run. The credential passed signature and status checks when the site was built.",
  suspended:
    "This credential is suspended while the program reviews an appeal.",
  revoked:
    "The program revoked this credential. The signed status list records its revocation.",
  "self-reported": "The project reported this result. The program has yet to confirm it independently.",
};
const CONF_TONE = { "in-verification": "amber", verified: "signal", suspended: "amber", revoked: "faint", "self-reported": "faint" };

/** The display state for one claim: the entry status refined by the verdict. */
function displayState(conformance, verdict) {
  if (conformance.status === "verified" && verdict?.state === "suspended") return "suspended";
  return conformance.status;
}


/**
 * The probe's dated, classified fact for the provenance panel, when the
 * entry names a probe endpoint and the daily probe has a result for it.
 * Enforcement language is NEVER rendered without a probe result behind it,
 * and an open endpoint is stated honestly, not shamed.
 */
function probeFact(entry, probes) {
  if (entry.kind !== "service" && entry.kind !== "implementation") return "";
  const probe = probes?.results?.[entry.slug];
  if (!probe) return "";
  const checked = `checked ${esc(probes.probedAt)}`;
  if (probe.status === "enforcing") return `<dd class="dprobe tone-signal">enforcement verified, ${checked}</dd>`;
  if (probe.status === "open") return `<dd class="dprobe">open (no proof required), ${checked}</dd>`;
  return `<dd class="dprobe tone-faint">unreachable, ${checked}</dd>`;
}

// Row marks: first-party entries carry the KYA-OS mark, partner entries their
// own brand asset (both theme-paired like the nav logo); everything else
// keeps the first-letter box. A fixed slot keeps every name aligned.
const KYA_MARK_SLUGS = new Set(["kya-os-mcp", "kya-os-demo-server", "kya-os-schema", "kya-os-walkthrough"]);
// KnowThat.ai is always the red mark: the owner wants the brand red on both
// themes, so the theme-paired slot points at the same asset twice.
const BRAND_LOGOS = { "knowthat-ai": { onDark: "/img/knowthat-mark-onlight.png", onLight: "/img/knowthat-mark-onlight.png" } };
function rowMark(entry) {
  if (KYA_MARK_SLUGS.has(entry.slug)) {
    return `<span class="dmark dmark-logo" aria-hidden="true"><img class="mark mark-white" src="/img/kya-mark-white.svg" alt="" width="14" height="16" /><img class="mark mark-black" src="/img/kya-mark-black.svg" alt="" width="14" height="16" /></span>`;
  }
  const brand = BRAND_LOGOS[entry.slug];
  if (brand) {
    return `<span class="dmark dmark-logo dmark-wide" aria-hidden="true"><img class="mark mark-white" src="${brand.onDark}" alt="" height="16" /><img class="mark mark-black" src="${brand.onLight}" alt="" height="16" /></span>`;
  }
  return `<span class="dmark" aria-hidden="true">${esc(entry.name.charAt(0))}</span>`;
}

function claimScope(c) {
  if (c.scope !== "subset") return conformanceLabel(c);
  return `${c.level}${c.tier ? ` ${tierLabel(c.tier)}` : ""} subset`;
}

// Keep long category names in the expanded panel, while retaining the level,
// tier and scope wherever a visitor encounters the collapsed claim.
export function compactClaim(c) {
  if (c.scope !== "subset") return claimScope(c);
  const n = c.categories.length;
  return `${claimScope(c)}, ${n} ${n === 1 ? "category" : "categories"}`;
}

function claimCell(c, verdict, waveSeed, state) {
  // The status chip is unlinked in the disclosure. Its credential or
  // evidence link is in the panel, outside the summary click target.
  const status = c ? conformanceStatusChip(c, { link: false, verdict, bare: true }) : "Listed";
  const wave = c ? waveformSvg(waveSeed, CLAIM_WAVE) : flatWaveSvg(CLAIM_WAVE);
  return `<span class="dclaim ${c ? `tone-${CONF_TONE[state]}` : "dclaim-none"}">
    <span class="dclaim-head">${wave}${status}</span>
    <span class="dclaim-label">${c ? esc(compactClaim(c)) : "No claim yet"}</span>
  </span>`;
}

function categoryList(c) {
  if (c?.scope !== "subset") return "";
  return `<div class="dcats"><h3>Claimed categories</h3>
    <ul>${c.categories.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
  </div>`;
}

// The panel draws the row's wave longer: the same seed, so its first 16
// bars are the row's 16.
const PANEL_WAVE = { bars: 48, trackHeight: 30, barWidth: 3, gap: 2.2 };

/** A signature shortened for display: enough to recognize, never to rely on. */
function shortSignature(proofValue) {
  return proofValue.length > 20 ? `${proofValue.slice(0, 10)}...${proofValue.slice(-6)}` : proofValue;
}

/**
 * The verify command for a credential, with a copy button that
 * /ui/copy-prompt.js reveals (no JS, no dead button: the command itself is
 * selectable text).
 */
function verifyBlock(slug, attestationUrl) {
  const id = `verify-${slug}`;
  return `<div class="pverify">
              <div class="pverify-head"><span>Verify it yourself from a clone of this registry's repo</span><button type="button" class="copy-cmd" data-copy-target="${esc(id)}" data-copied="Copied" hidden>Copy</button></div>
              <pre class="pcmd" id="${esc(id)}">curl -s ${esc(attestationUrl)} | node scripts/verify-credential.mjs -</pre>
            </div>`;
}

/**
 * The expanded row: the provenance panel. On the left, the wave drawn large
 * with its origin and the versioned facts. The right column gives the
 * status, category list and links. The verify command spans both. The
 * probe's reported deployment version sits beside the claim - two facts
 * side by side, equality never asserted here (the claim's verification
 * thread documents the tie).
 */
function provenancePanel(entry, { c, verdict, state, waveSeed, probeFact, provenanceVersion }) {
  const fact = (term, value, cls = "") => `<div><dt>${term}</dt><dd${cls ? ` class="${cls}"` : ""}>${value}</dd></div>`;
  const identifiers = (items) => items.map((item) => `<span>${esc(item)}</span>`).join(", ");
  const facts = [];
  if (c) {
    facts.push(fact("Claim", `<a href="${esc(conformanceLevelUrl(c))}" aria-label="${esc(conformanceLabel(c))}">${esc(claimScope(c))}</a>`));
    facts.push(fact("Suite", esc(c.suiteVersion)));
    if (provenanceVersion) facts.push(fact("Deployed", esc(provenanceVersion), "dprov"));
  }
  if (probeFact) facts.push(`<div><dt>Live probe</dt>${probeFact}</div>`);
  if (verdict?.id32) facts.push(fact("Credential", `<code>${esc(verdict.id32)}</code>`));
  if (entry.buildsOn?.length) {
    const labels = projectDependencies(entry.buildsOn).map(({ label }) => label);
    facts.push(fact("Builds on", identifiers(labels)));
  }
  if (entry.standards?.length) facts.push(fact("Standards", identifiers(entry.standards)));
  facts.push(fact("Listed", esc(entry.listedAt)));

  const signature = c
    ? `<div class="psig tone-${CONF_TONE[state]}">${waveformSvg(waveSeed, PANEL_WAVE)}<p class="psig-cap">${
        verdict?.signature
          ? `Drawn from signature <code>${esc(shortSignature(verdict.signature))}</code>`
          : "Claim preview. No credential issued yet."
      }</p></div>`
    : "";
  const note = c ? CONF_TEXT[state] : "Listed in the registry, with no conformance claim yet.";

  const links = [`<a href="${esc(entry.homepage)}">homepage -&gt;</a>`];
  if (entry.repo && entry.repo !== entry.homepage) links.push(`<a href="${esc(entry.repo)}">repo -&gt;</a>`);
  if (c?.attestationUrl) links.push(`<a href="${esc(c.attestationUrl)}">credential -&gt;</a>`);
  if (c?.evidenceUrl) links.push(`<a href="${esc(c.evidenceUrl)}">evidence -&gt;</a>`);
  if (entry.contact?.github) links.push(`<a href="https://github.com/${esc(entry.contact.github)}">@${esc(entry.contact.github)} -&gt;</a>`);

  return `<div class="dexpand">
          <div class="prov">
            ${signature}
            <dl class="pfacts">${facts.join("")}</dl>
          </div>
          <div class="pactions">
            <p class="pnote">${esc(note)}</p>
            ${categoryList(c)}
            <div class="dlinks">${links.join("\n              ")}</div>
          </div>
          ${c?.attestationUrl ? verifyBlock(entry.slug, c.attestationUrl) : ""}
        </div>`;
}

function directoryRow(entry, probes, verdicts) {
  const c = entry.conformance;
  const verdict = verdicts.get(entry.slug);
  const probeLine = probeFact(entry, probes);
  const provenanceVersion = c ? probes?.results?.[entry.slug]?.provenanceVersion : undefined;
  const state = c && displayState(c, verdict);
  // The wave: seeded by the credential's SIGNATURE once there is one to
  // fingerprint (verdict.waveSeed, from proof.proofValue - the same seed the
  // entry's badge draws with, so the row and the badge are one wave), and by
  // the claim itself while the entry carries no credential.
  const waveSeed = verdict?.waveSeed ?? (c && claimWaveSeed(entry.slug, c));
  const cell = claimCell(c, verdict, waveSeed, state);
  return `      <details class="drow k-${esc(entry.kind)}" data-slug="${esc(entry.slug)}" id="${esc(directoryAnchor(entry.slug))}">
        <summary class="dgrid">
          <span class="dname">${rowMark(entry)}<span class="dname-text"><span class="dtitle">${esc(entry.name)}</span><span class="dtype">${esc(entry.kind)}</span></span></span>
          <span class="dwhat">${esc(entry.description)}</span>
          <span class="dconf">${cell}</span>
          <span class="caret" aria-hidden="true"></span>
        </summary>
        ${provenancePanel(entry, { c, verdict, state, waveSeed, probeFact: probeLine, provenanceVersion })}
      </details>`;
}

/** The add-your-project strip under the lede: one invitation, one action. */
export function sectionAddCta() {
  return `  <div class="cta-strip">
    <span class="cta-lede">Building with KYA-OS? Get a directory listing and a README badge.</span>
    <a class="btn-solid" href="#build-entry">Add project</a>
  </div>`;
}

/** The directory: CSS-only type filter + expandable registry rows. */
export function sectionDirectory(rendered, probes, verdicts) {
  const counts = { all: rendered.length };
  for (const entry of rendered) counts[entry.kind] = (counts[entry.kind] ?? 0) + 1;
  // Only kinds with entries get a radio and a label: an empty filter is a
  // dead end, and a radio without its label would still be reachable with
  // the arrow keys. (The CSS filter's selectors for absent kinds simply never
  // match.) One noun form throughout - the kind's own name, as each row
  // prints it.
  const types = ["all", ...KINDS].filter((t) => t === "all" || (counts[t] ?? 0) > 0);
  const inputs = types
    .map((t, i) => `    <input type="radio" name="kind-filter" id="f-${t}"${i === 0 ? " checked" : ""} />`)
    .join("\n");
  const chips = types
    .map((t) => `      <label class="filter-chip" for="f-${t}">${esc(`${t} ${counts[t]}`)}</label>`)
    .join("\n");
  const hints = types
    .filter((t) => TYPE_DEFS[t] !== "")
    .map((t) => `<span class="fh fh-${t}">${esc(TYPE_DEFS[t])}</span>`)
    .join("");
  const rows = directorySorted(rendered)
    .map((entry) => directoryRow(entry, probes, verdicts))
    .join("\n");
  return `  <section class="dir">
${inputs}
    <div class="filter-row">
${chips}
    </div>
    <p class="filter-hint">${hints}</p>
    <div class="dtable">
      <div class="dgrid dhead" aria-hidden="true"><span>Project</span><span>Description</span><span>Conformance</span><span></span></div>
${rows}
      <div class="dfoot"><a href="#build-entry">Add your project &rarr;</a></div>
    </div>
    <p class="dnote">Verified projects appear first. Open a row to see its evidence and any dated probe results. A flat line means the project has no conformance claim.</p>
  </section>`;
}

/**
 * The builders hero: the registry's own signatures. Every verified
 * credential's wave, drawn long from the same seed its row and badge use,
 * with what it attests; then the counts in one sentence. The page is about
 * proof, so the first thing it shows is proof - no title decrypt, no
 * eyebrow.
 */
const HERO_WAVE = { bars: 96, trackHeight: 44, barWidth: 3, gap: 2.4 };

export function builderHero(rendered, verdicts) {
  const verified = directorySorted(rendered).filter((entry) => verdicts.get(entry.slug)?.state === "verified");
  const signatures = verified
    .map((entry) => {
      const verdict = verdicts.get(entry.slug);
      return `      <a class="hsig" href="#${esc(directoryAnchor(entry.slug))}">
        <span class="hsig-wave tone-signal">${waveformSvg(verdict.waveSeed, HERO_WAVE)}</span>
        <span class="hsig-meta"><span class="hsig-name">${esc(entry.name)}</span><span class="hsig-claim">${esc(compactClaim(entry.conformance))} <code>${esc(verdict.id32.slice(0, 8))}</code></span></span>
      </a>`;
    })
    .join("\n");
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  return `  <header class="hero hero-builders">
    <h1>Builders</h1>
    <p class="lede">Find a project and open its row to check the evidence. You can list your own project without submitting a conformance claim.</p>
${verified.length > 0 ? `    <div class="hsigs">\n${signatures}\n    </div>\n` : ""}    <p class="hsig-caption"><span class="hsig-count">${esc(count(verified.length, "verified credential", "verified credentials"))}, ${esc(count(rendered.length, "project", "projects"))}.</span><span>Each wave is drawn from its credential's signature: no two match, and a reissue draws a new one.</span></p>
  </header>`;
}

/** The three "start here" on-ramps. */
export function sectionStartHere() {
  return `  <section>
    <h2>Start here</h2>
    <div class="rule"></div>
    <div class="grid-3">
      <div class="panel-card">
        <a class="pc-title" href="${PLAYGROUND_URL}">Poke a live server</a>
        <p>Call a tool on a live KYA-OS server and inspect the signed result before running your own server.</p>
        <p class="pc-sub">raw endpoint: <code>POST ${DEMO_MCP_URL}</code></p>
        <a class="pc-link" href="${PLAYGROUND_URL}">open the playground -&gt;</a>
      </div>
      <div class="panel-card">
        <a class="pc-title" href="/conformance/">Run the Core tests</a>
        <p>Compare your verifier with the reference implementation. See which inputs it accepts and which it rejects.</p>
        <a class="pc-link" href="/conformance/#how-verification-works">Submit a claim &rarr;</a>
      </div>
      <div class="panel-card">
        <a class="pc-title" href="${REVOKED_TREE_URL}">See it in action</a>
        <p>REVOKED: an on-chain kill switch for wallet agents. A genuinely revoked credential is anchored on-chain right now.</p>
        <a class="pc-link" href="/use-cases/">use-cases -&gt;</a>
      </div>
    </div>
  </section>`;
}

/** Explain how a published listing progresses through verification. */
export function sectionSubmit() {
  const rung = (chip, note) => `      <span class="rung">${chip}<span class="rung-note">${note}</span></span>`;
  return `  <section id="submit">
    <h2>After you’re listed</h2>
    <div class="rule"></div>
    <p class="section-lede">A <a href="#build-entry">directory listing</a> describes your project. You can <a href="/conformance/#the-badge">preview its README badge</a> and submit test results separately.</p>
    <div class="ladder">
${[
    rung(`<span class="chip st-listed">listed</span>`, "registry entry"),
    rung(`<span class="chip st-self">self-reported</span>`, "your results"),
    rung(`<span class="chip st-inverif">&#9676; in verification</span>`, "issue open"),
    rung(`<span class="chip st-verified demo">&check; verified</span>`, "signed credential"),
  ].join(`\n      <span class="ladder-arrow" aria-hidden="true">-&gt;</span>\n`)}
    </div>
    <p class="ladder-copy">To add evidence later, <a href="/conformance/#how-verification-works">submit a claim</a>. Services can also include a <code>probeUrl</code> for the daily enforcement check.</p>
  </section>`;
}
