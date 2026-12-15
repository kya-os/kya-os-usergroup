// Registry claims use the starter pin and retain their original subset labels.
// The separate DIF quickstart and adapter guide are assembled in pages.mjs.
import { CLAIM_WAVE, claimWaveSeed, directoryAnchor } from "../../scripts/lib/builder-entry.mjs";
import { CONFORMANCE_LEVELS } from "../../scripts/lib/registry-enums.mjs";
import { BADGE_WORKER_DOC_URL, CONFORMANCE_MD_URL, MCP_REPO_URL, SUITE, STARTER_URL, REPO_URL, SUBMISSION_ISSUE_URL } from "./constants.mjs";
import { conformanceLabel, conformanceLevelUrl, levelUrl, withConformance } from "./data.mjs";
import { esc, promptBlock, selectField, externalIcon } from "./html.mjs";
import { badgeState, badgeWidth } from "./badge.mjs";
import { BADGE_EMBED, BADGE_EMBED_SLUG, snippetText, STARTER_RUNS } from "./snippets.mjs";
import { compactClaim } from "./sections.mjs";
import { tierOptions } from "./suite.mjs";
import { waveformSvg } from "./waveform.mjs";

const AAP_URL = `${CONFORMANCE_MD_URL}#audit-assurance-profile-conformance`;
const SUITE_MANIFEST_URL = `${MCP_REPO_URL}/blob/${SUITE.commit}/conformance/SUITE-MANIFEST.json`;

const LEVELS = [
  ["L1", "Level 1 - Core Crypto", "Create identities, sign and verify data, and publish discovery metadata."],
  ["L2", "Level 2 - Full Session", "Add handshakes, replay prevention and signed proofs that bind requests to responses."],
  ["L3", "Level 3 - Full Delegation", "Add credential issuance, delegation chains and revocation checks."],
];

const brandCell = (size) =>
  `<span class="bl-brand"><img class="mark mark-white" src="/img/kya-mark-white.svg" alt="" width="${size}" height="${size + 2}" /><img class="mark mark-black" src="/img/kya-mark-black.svg" alt="" width="${size}" height="${size + 2}" />KYA-OS</span>`;

/**
 * The README embed block: the visible line with the placeholder slug
 * highlighted (the preview module fills it in), the raw <pre> the copy
 * button reads, and the button - the copy-prompt pattern.
 */
function embedBlock() {
  const [before, middle, after] = esc(snippetText(BADGE_EMBED)).split(BADGE_EMBED_SLUG);
  const slot = (name) => `<span class="hl" data-embed-${name}>${BADGE_EMBED_SLUG}</span>`;
  return `<div class="code-wrap embed-wrap">
          <div class="embed-snippet" data-snippet="${BADGE_EMBED.id}">${before}${slot("slug")}${middle}${slot("anchor")}${after}</div>
          <pre id="${BADGE_EMBED.id}" hidden aria-hidden="true">${esc(snippetText(BADGE_EMBED))}</pre>
          <button type="button" class="copy-code" data-copy-target="${BADGE_EMBED.id}" hidden>[ copy ]</button>
        </div>`;
}

/**
 * Preview your badge: slug + claimed level in, the grey unverified lockup
 * and the README embed out. The lockup is drawn at build time for the
 * placeholder and redrawn client-side by /ui/badge-preview.js from the same
 * waveform bytes and the same seed derivation the directory row uses; the
 * same module fills the slug into the embed. Visual only - the label says
 * so. Changing the preview tier only changes its illustrative wave.
 */
function badgePreview(rendered, verdicts) {
  const level = CONFORMANCE_LEVELS[0];
  const seed = claimWaveSeed(BADGE_EMBED_SLUG, { level, tier: "core", scope: "full" });
  const levels = CONFORMANCE_LEVELS.map((l) => `<option value="${l}">${l}</option>`).join("");
  // The real-badge example derives its caption, alt, and width from the same
  // badgeState() the artifact renders from, so suspend/revoke can never leave
  // the page claiming a state the SVG no longer draws.
  const example = rendered.find((entry) => entry.slug === "kya-os-mcp");
  const exampleLine = example
    ? (() => {
        const state = badgeState(example, verdicts.get(example.slug));
        const { message } = state;
        return `<p class="micro">Current badge for @kya-os/mcp</p>
        <div class="bp-real"><img class="bp-badge" src="/badge/kya-os-mcp.svg" alt="KYA-OS conformance: ${esc(message)}" width="${badgeWidth(state)}" height="20" /> <a href="/badge/kya-os-mcp.svg">Open badge</a></div>`;
      })()
    : "";
  return `<div class="badge-preview">
        <form id="badge-preview" class="eb bp-form" hidden novalidate>
          <div class="eb-field"><label class="eb-label" for="bp-slug">your slug</label><input id="bp-slug" name="slug" type="text" maxlength="40" placeholder="${BADGE_EMBED_SLUG}" autocomplete="off" spellcheck="false" /></div>
          <div class="eb-field"><label class="eb-label" for="bp-level">claimed level</label>${selectField("bp-level", "Claimed level", levels, "level")}</div>
          <div class="eb-field"><label class="eb-label" for="bp-tier">test tier</label>${selectField("bp-tier", "Test tier", tierOptions(), "tier")}</div>
        </form>
        <span class="badge-lockup bl-preview">
          ${brandCell(11)}
          <span class="bl-wave" id="bp-wave">${waveformSvg(seed, CLAIM_WAVE)}</span>
          <span class="bl-state">listed</span>
        </span>
        <p class="micro">Preview seed <span id="bp-seed">${esc(seed)}</span></p>
        ${exampleLine}
        <p class="note">Once listed, paste this into your README. The registry determines the badge status.</p>
        ${embedBlock()}
      </div>`;
}

function sectionBadge(rendered, verdicts) {
  return `<section id="the-badge">
    <details class="fold">
      <summary>Preview your README badge</summary>
      <div class="badge-copy">
        ${badgePreview(rendered, verdicts)}
        <p class="note">Each build checks the signed credential and its status. Only a valid credential with clear status bits earns a green badge. Revoked and suspended credentials retain their public evidence.</p>
        <p class="see-all"><a href="${BADGE_WORKER_DOC_URL}">Badge states and deployment ${externalIcon}</a></p>
      </div>
    </details>
  </section>`;
}

function starterRun() {
  const lines = STARTER_RUNS.map(({ id, text }) => `<div class="starter-run" id="run-${id}">
    <pre id="${id}" class="pcmd" data-snippet="${id}">${text}</pre>
    <button class="copy-cmd" type="button" data-copy-target="${id}" hidden>Copy</button>
  </div>`);
  return `<div class="starter-select">
    ${selectField("claim-tier", "Choose the tier to submit", tierOptions())}
    ${lines.join("")}
  </div>`;
}

function sectionHow() {
  return `<section id="how-verification-works" class="more">
    <h2>Submit a registry claim</h2>
    <p class="intro">Run the <a href="${STARTER_URL}">registry starter</a> against your implementation. It uses the same suite <b>${esc(SUITE.version)}</b> as the explorer. Choose Core first, Adversarial for just the extra cases, or Full suite for all <b>${SUITE.vectors}</b> vectors.</p>
    <ol class="path">
      <li><div><strong>Connect your implementation</strong>Copy the starter into your repository. Set your package details, run <code>npm ci</code> and <code>npm run fetch-suite</code>, then connect your adapter. Other languages can use the <a href="${REPO_URL}/blob/main/conformance/starter/examples/report.contract.md">JSON report format</a>.</div></li>
      <li><div><strong>Run the tier you want to claim</strong>Commit your changes with a DCO sign-off. Run the starter at that commit.
        ${starterRun()}
        Check the skipped cases. A subset must cover every case in each category you name.</div></li>
      <li><div><strong>Request an independent run</strong>Run <code>npm run claim -- --subject https://example.org --level L1</code>. Replace the example URL with your registry homepage or repository URL and choose the level you implement. The starter reads the tier from your report. Link <code>claim.json</code> and include reproduction steps in the submission form. Add the issue URL to your <a href="${REPO_URL}/blob/main/CONTRIBUTING.md">registry entry</a>.</div></li>
    </ol>
    <p class="intro" id="why-conform">Only a complete run of both tiers demonstrates full hardening. The reference quickstart tests the reference implementation. You can also list a project without a claim.</p>
    <div class="actions"><a class="primary" href="${STARTER_URL}">Open starter ${externalIcon}</a><a href="${SUBMISSION_ISSUE_URL}">Submit claim ${externalIcon}</a></div>
    <details class="fold" id="levels"><summary>Protocol levels and claim details</summary>
      <p>The <a href="${CONFORMANCE_MD_URL}">Protocol Core levels</a> are cumulative capability tiers. The number of vectors you run does not determine your level.</p>
      ${LEVELS.map(([level, name, description]) => `<p><a href="${levelUrl(level)}">${level} <span class="pc-tag">${name}</span></a><br />${description}</p>`).join("\n")}
      <p>Entity Card Assurance L1 to L3 and <a href="${AAP_URL}">Audit Assurance Profiles</a> (AAP-0 to AAP-4) are separate claims.</p>
      <p>For <code>core</code>, use the Core hash. For <code>all</code>, use the full hash. The <code>adversarial</code> tier uses both hashes to identify the cases outside Core. Earlier claims keep their original suite version.</p>
      <p><a href="${SUITE_MANIFEST_URL}">Starter manifest</a> (${SUITE.categories} categories)<br />Core <code>${SUITE.coreVectorSetHash}</code><br />Full <code>${SUITE.vectorSetHash}</code></p>
      ${promptBlock("prompt-prove-conformance")}
    </details>
  </section>`;
}

/**
 * One table row per registry entry that carries a conformance claim: the
 * name (linking its directory row), the honest claim label (a subset never
 * renders bare) linking its level, the suite, the status chip (green only
 * as the credential link), and the links - the repo when the entry names
 * one, else its homepage, plus the credential when a status carries one.
 */
/**
 * The status cell renders the badge this build emitted for the entry
 * (dist/badge/<slug>.svg), not a separate chip: the same artifact an adopter
 * embeds, from the same verdict, so the page cannot claim a state its own
 * badge would not draw. badgeState() already fails closed without a verdict.
 * The alt text carries the state for anyone who cannot see the image.
 */
function badgeCell(entry, verdict) {
  const state = badgeState(entry, verdict);
  const { message } = state;
  const img = `<img class="ibadge-img" src="/badge/${esc(entry.slug)}.svg" alt="KYA-OS conformance: ${esc(message)}" width="${badgeWidth(state)}" height="20" loading="lazy" />`;
  const href = entry.conformance.attestationUrl ?? entry.conformance.evidenceUrl;
  return href ? `<a href="${esc(href)}">${img}</a>` : img;
}

function coverageCell(c) {
  const url = esc(conformanceLevelUrl(c));
  if (c.scope !== "subset") return `<a href="${url}">${esc(conformanceLabel(c))}</a>`;
  return `<details>
    <summary aria-label="${esc(conformanceLabel(c))}">${esc(compactClaim(c))}</summary>
    <ul>${c.categories.map((name) => `<li>${esc(name)}</li>`).join("")}</ul>
    <a href="${url}">Level requirements ${externalIcon}</a>
  </details>`;
}

function implementationRow(entry, verdicts) {
  const c = entry.conformance;
  const links = [entry.repo ? `<a href="${esc(entry.repo)}">Repo ${externalIcon}</a>` : `<a href="${esc(entry.homepage)}">Site ${externalIcon}</a>`];
  if (c.attestationUrl) links.push(`<a href="${esc(c.attestationUrl)}">Credential ${externalIcon}</a>`);
  return `        <tr>
          <td class="iname"><a href="/builders/#${esc(directoryAnchor(entry.slug))}">${esc(entry.name)}</a></td>
          <td class="iclaim">${coverageCell(c)}</td>
          <td class="isuite">${esc(c.suiteVersion)}</td>
          <td class="ibadge">${badgeCell(entry, verdicts.get(entry.slug))}</td>
          <td class="ilinks">${links.join(" ")}</td>
        </tr>`;
}

/** The implementations table, scrolling inside .itable, ending in the claim CTA row. */
function sectionImplementations(conformanceEntries, verdicts) {
  const cta = conformanceEntries.length === 0 ? "no conformance claims yet" : "your implementation here";
  return `  <section id="implementations" class="more">
    <h2>Implementations</h2>
    <p class="intro">Each result belongs to the suite version shown. Linked badges open the supporting evidence.</p>
    <div class="itable">
      <table class="impl">
        <thead><tr><th scope="col">Implementation</th><th scope="col">Claim</th><th scope="col">Suite</th><th scope="col">Status</th><th scope="col">Links</th></tr></thead>
        <tbody>
${conformanceEntries.map((entry) => implementationRow(entry, verdicts)).join("\n")}
        </tbody>
        <tfoot><tr><td colspan="5" class="ifoot">${cta} - <a href="#how-verification-works">submit a claim &rarr;</a></td></tr></tfoot>
      </table>
    </div>
  </section>`;
}

export function sectionsConformance(rendered, verdicts) {
  return [sectionHow(), sectionImplementations(withConformance(rendered), verdicts), sectionBadge(rendered, verdicts)].join("\n");
}
