import { esc, selectField, externalIcon } from "./html.mjs";
import { CHECK_KEY } from "./snippets.mjs";
import { MCP_REPO_URL, STARTER_URL } from "./constants.mjs";
import { catalog, source, tierOptions, vectorBase } from "./suite.mjs";

const tree = `${MCP_REPO_URL}/tree/${catalog.commit}/conformance/vectors`;
const spec = `${source}/CONFORMANCE.md`;

export function guideHeader() {
  return `<header class="guide">
    <div class="eyebrow">KYA-OS Builders</div>
    <h1>Conformance<span>.</span></h1>
    <p>A vector is a test case with an expected result.</p>
    <p>Start with ${catalog.coreVectorCount} Core cases to check what your verifier accepts and what it rejects.</p>
    <div class="after-run"><a href="#vectors">Browse vectors</a><a href="#adapter">Test your code</a><a href="#how-verification-works">Submit a claim</a><a href="#implementations">See results</a></div>
  </header>`;
}

export function explorer() {
  return `<section class="explorer" id="vectors" data-source="${vectorBase}" data-release="${catalog.commit}">
    <div class="section-head"><h2>Vector explorer</h2><a href="${tree}">Source files ${externalIcon}</a></div>
    <p class="intro">Search by ID or behavior. Each row links to the original fixture. A correct rejection counts as a passing test.</p>
    <p id="fallback">Read the <a href="${source}/conformance/core-tier.json">Core ID list</a> or <a href="/conformance/vectors.json">download the complete index</a>.</p>
    <div id="catalog" hidden>
      <div class="filters">
        <input type="search" id="query" aria-label="Find a vector" placeholder="Search vectors by ID or behavior" />
        ${selectField("tier", "Filter by test scope", tierOptions())}
        ${selectField("category", "Filter by category", '<option value="">All categories</option>')}
        <button id="reset" type="button">Reset</button>
      </div>
      <div class="match-info">
        <span id="matches" role="status"></span>
        <span>Expected decision</span>
      </div>
      <ul id="results"></ul>
      <button id="show-more" type="button" hidden>Show more</button>
    </div>
  </section>`;
}

export function adapter() {
  return `<section class="more" id="adapter">
    <h2>Test your own&nbsp;implementation</h2>
    <p class="intro">First, get the reference results for <a href="/conformance/?tier=core&amp;category=did-key-resolution#vectors">three Core cases</a>. Run this from the DIF repository root.</p>
    <pre class="one-line">pnpm run conformance --tier core --category did-key-resolution</pre>
    <p class="intro">Your code should resolve the valid Ed25519 key and reject the malformed key and the wrong DID method. Compare your results with the reference run.</p>
    <details class="fold">
      <summary>Test the four authority examples</summary>
      <p>Can an agent with read access grant admin rights? Build a verifier that follows the delegation chain and rejects that grant, even when the signature is valid.</p>
      <p>Connect your verifier to the <a href="${STARTER_URL}">registry starter</a>. Implement <code>verifyDelegationChain</code> and <code>verifyStatusList</code> in <code>src/adapter.ts</code>, then run <code>npm run conformance -- --tier core</code>.</p>
      <p>In the <a href="/conformance/?tier=core&amp;category=delegation-chain#vectors">delegation tests</a>, accept the narrower read grant. Reject the admin grant and the tampered signature. In the <a href="/conformance/?tier=core&amp;q=revoked-credential#vectors">revocation test</a>, reject the grant even though its signature is valid.</p>
    </details>
    <details class="fold">
      <summary>Try your own TypeScript resolver</summary>
      <p>In <code>my-resolver.ts</code>, export a function named <code>acceptsDidKey</code> that calls your resolver. Return <code>true</code> for a usable Ed25519 key and <code>false</code> for rejected input. Save the following as <code>check-key.ts</code> beside it at the repository&nbsp;root.</p>
      <div class="code-wrap has-copy">
        <pre class="code-block" data-snippet="${CHECK_KEY.id}">${esc(CHECK_KEY.text)}</pre>
        <pre id="${CHECK_KEY.id}" hidden>${esc(CHECK_KEY.text)}</pre>
        <button type="button" class="copy-code" data-copy-target="${CHECK_KEY.id}" hidden>Copy example</button>
      </div>
      <p>Run <code>pnpm exec tsx check-key.ts</code>. Check that the three decisions match. For the rest of Core, implement <a href="${source}/conformance/types.ts#L830-L901">ConformanceAdapter</a> and pass it to <code>runConformance</code> with <code>filterVectorsByTier(loadVectors(), "core")</code>.</p>
      <p>Return <code>fail</code> for rejected input. Throwing counts as a harness error. Compare required report fields as well as decisions. Check the skipped count before reporting coverage. <a href="${source}/conformance/reference-adapter.ts">See the reference adapter ${externalIcon}</a></p>
    </details>
    <details class="fold">
      <summary>Use Python or another language</summary>
      <p>Read the <a href="${tree}">JSON files</a>, keep the IDs in <a href="${source}/conformance/core-tier.json">core-tier.json</a> and pass each <code>input</code> to your implementation. Compare its decision with <code>expected</code> and any required <code>expectedReport</code> fields. Keep the ID of each mismatch.</p>
      <p>Run the independent Python verifier with the standard library. It groups related checks, so its output has a different count.</p>
      <pre class="one-line">python3 conformance/verify.py --tier core</pre>
      <p>For a separate comparison of TypeScript and Python on generated Entity Cards, use <code>pnpm run conformance:differential</code>.</p>
    </details>
    <details class="fold">
      <summary>Debug a mismatch</summary>
      <p>Search the <a href="#vectors">explorer</a> for the failing ID and compare the fixture’s time, keys, input and expected decision with your run. Use <code>--category signed-proof</code> to narrow a proof failure and <code>--json</code> for the full report.</p>
      <p>The <a href="https://schema.kya-os.org/schema-index.json">DIF schema index</a> describes document structure. The original and tampered <a href="${vectorBase}signed-proof.json#L6">proof examples</a> both fit the <a href="https://schema.kya-os.org/v1/protocol/proof/detached/v1.4.0">detached proof schema</a>. Signature verification tells them apart.</p>
    </details>
    <details class="fold">
      <summary>Check suite hashes and reference-only cases</summary>
      <p>From <a href="${spec}">DIF release ${catalog.release}</a>, run <code>node conformance/suite-hash.mjs --check</code>. Core has its own hash so changes outside Core can leave the baseline stable.</p>
      <p>Core <code>${catalog.coreVectorSetHash}</code></p>
      <p>Full <code>${catalog.vectorSetHash}</code></p>
      <p><code>pnpm run conformance --tier all --reference</code> runs ${catalog.referenceInclusiveCount} cases, including ${catalog.referenceInclusiveCount - catalog.vectorCount} extra cases beyond the ${catalog.vectorCount} normative ones. The <a href="${spec}#the-normative-suite-and-the-reference-suite">reference suite</a> checks choices the protocol leaves open.</p>
    </details>
  </section>`;
}
