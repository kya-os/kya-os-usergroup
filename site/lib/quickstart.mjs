import { esc, externalIcon } from "./html.mjs";
import { catalog, commands, manifest, tiers } from "./suite.mjs";

// Link to the twelve DIF categories with labels that describe the behavior.
const topics = {
  "signed-proof": "Signed tool responses",
  "card-proof": "Signed requests",
  "delegation-chain": "Delegated permissions",
  "status-list": "Revocation and suspension",
  "entity-card": "Entity Cards and attestations",
  negotiation: "Client and server negotiation",
  "audit-integrity": "Audit log integrity",
  "did-key-resolution": "Public keys (did:key)",
  "did-web-resolution": "Web identities (did:web)",
  "did-webvh-resolution": "Identity history (did:webvh)",
  "agent-deployment": "Agent deployments",
  "workload-identity": "Workload identity",
};

export function coverageBreakdown() {
  const totals = new Map();
  for (const { category } of catalog.vectors) totals.set(category, (totals.get(category) ?? 0) + 1);
  if (totals.size !== Object.keys(topics).length || [...totals.keys()].some((c) => !Object.hasOwn(topics, c))) {
    throw new Error("Review the category names in the suite breakdown");
  }
  const groups = Object.entries(topics).map(([category, label]) =>
    `<li><a href="/conformance/?tier=all&amp;category=${category}#vectors">${label}<span>${totals.get(category)}</span></a></li>`);
  const extra = catalog.referenceInclusiveCount - catalog.vectorCount;
  return `<details class="fold inventory">
    <summary>What do the ${catalog.vectorCount} tests cover?</summary>
    <p>The full suite includes ${catalog.coreVectorCount} Core tests and ${catalog.adversarialVectorCount} additional checks, including <a href="/conformance/?tier=all&amp;q=legacy#vectors">older 1.x formats</a>. Pick a topic to see the inputs and expected decisions.</p>
    <ul>${groups.join("")}</ul>
    <p>The optional <code>--reference</code> run checks choices specific to the reference implementation. It adds ${extra} cases for a total of ${catalog.referenceInclusiveCount}. Those extra cases are outside registry claims.</p>
  </details>`;
}

// Use native radio buttons for keyboard navigation and an offline, JS-free
// quickstart. Each command is static. Selecting a scope only changes visibility.
export function quickstart(home = false) {
  const option = ({ flag, title, count, detail }) => `
    <label class="scope">
      <input type="radio" name="scope" value="${flag}" aria-controls="cmd-${flag}"${flag === "core" ? " checked" : ""} />
      <span><strong>${title}</strong><small>${detail}</small></span>
      <span class="qty">${count}</span>
    </label>`;
  const terminal = ({ flag, count }, index) => {
    const { id, text } = commands[index];
    const target = home ? `/conformance/?tier=${flag}#vectors` : "#vectors";
    const lines = text.split("\n").map((s) => `<span class="cl">${esc(s)}</span>`).join("");
    return `<div id="cmd-${flag}" class="terminal">
      <div class="term-bar">
        <span><span class="term-mark" aria-hidden="true">&gt;_</span> Terminal</span>
        <button type="button" data-copy-target="${id}" hidden>Copy commands</button>
      </div>
      <pre data-snippet="${id}"><code>${lines}</code></pre>
      <pre id="${id}" hidden aria-hidden="true">${esc(text)}</pre>
      <div class="expect"><span>Expected <svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m2.5 8 3.5 3.5 7.5-7.5"/></svg><strong>${count} passed</strong> &middot; 0 failed</span><a href="${target}">Browse vectors &rarr;</a></div>
    </div>`;
  };
  return `<section class="quick" id="quickstart" aria-labelledby="run-heading">
    <div class="section-head">
      <h2 id="run-heading">${home ? "Conformance quickstart" : "Run the reference&nbsp;implementation"}</h2>
      <a class="version" href="${manifest}">Suite ${catalog.suiteVersion} ${externalIcon}</a>
    </div>
    <p class="intro">Use Git, Node.js&nbsp;22.12+ and pnpm&nbsp;10 in a fresh directory.${home ? " This tests the KYA-OS reference implementation." : " After setup, rerun just the last line."}</p>
    <div class="start-grid">
      <div class="scopes" role="radiogroup" aria-label="Test scope">${tiers.map(option).join("")}</div>
      ${tiers.map(terminal).join("\n")}
    </div>
    ${coverageBreakdown()}
    ${home ? `<div class="after-run"><a href="/conformance/#adapter">Test your own implementation &rarr;</a><a href="/conformance/#how-verification-works">Submit a registry claim &rarr;</a></div>` : ""}
  </section>`;
}
