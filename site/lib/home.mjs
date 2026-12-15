import { readFileSync } from "node:fs";
import { reportFile, validateReleaseCoverage } from "../../scripts/release-coverage.mjs";
import { CONSENT_GUIDE_URL, CONTEXT7_EXAMPLE_URL, DOCS_QUICKSTART_URL, MCP_REPO_URL, MIGRATE_README_URL } from "./constants.mjs";
import { externalIcon } from "./html.mjs";
import { codeBlock } from "./highlight.mjs";
import { authorityDemo } from "./home-sections.mjs";
import { quickstart } from "./quickstart.mjs";
import { MIGRATE_AFTER, MIGRATE_BEFORE } from "./snippets.mjs";
import { catalog, source } from "./suite.mjs";

const arrow = `<svg class="action-arrow" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8h11M8.5 3l5 5-5 5"/></svg>`;

function hero() {
  return `<header class="welcome">
    <div>
      <div class="eyebrow">KYA-OS Builders</div>
      <h1>Verify an agent’s<br />authority<span>.</span></h1>
      <p>KYA-OS provides cryptographic accountability throughout an AI agent’s lifecycle.</p>
      <p>Verify identity and delegated authority. Log actions and access decisions in a tamper&#8209;evident audit trail <a href="/verify/">anyone can verify</a>.</p>
      <div class="actions">
        <a class="primary" href="#quickstart">Run ${catalog.coreVectorCount} Core tests ${arrow}</a>
        <a href="/conformance/#adapter">Test your own verifier ${arrow}</a>
      </div>
    </div>
    ${authorityDemo()}
  </header>`;
}

export function releaseEvidence() {
  const report = validateReleaseCoverage(JSON.parse(readFileSync(reportFile, "utf8")));
  const coverageUrl = `${MCP_REPO_URL}/pull/${report.pull}#issuecomment-${report.comment}`;
  return `<ul class="evidence" aria-label="Release evidence">
    <li><a href="/conformance/?tier=all#vectors"><span><strong>${catalog.vectorCount}</strong> conformance tests</span> ${arrow}</a></li>
    <li><a href="${coverageUrl}" title="@kya-os/mcp ${catalog.release} coverage report"><span><strong>${report.lines.toFixed(2)}%</strong> line coverage <small>@kya-os/mcp ${catalog.release}</small></span> ${externalIcon}</a></li>
    <li><a href="${source}/conformance/verify.py"><span>Independent <strong>Python</strong> verifier</span> ${externalIcon}</a></li>
  </ul>`;
}

function integrate() {
  return `<details class="fold" id="integrate">
    <summary>Add cryptographic proofs to an MCP server in two lines</summary>
    <p>Let clients verify which server signed a tool result and whether the content changed. Install <code>@kya-os/mcp</code> and call <code>withKyaOs</code> before <code>server.connect()</code>. Your tool handlers stay the same.</p>
    <div class="benefits">
      <div><strong>Server identity</strong>The server generates a fresh Ed25519 key pair and a public <code>did:key</code> at startup.</div>
      <div><strong>Client sessions</strong>Clients can use <code>_kyaos</code> to discover the server’s identity and start a handshake. Existing clients get automatic sessions.</div>
      <div><strong>Verifiable results</strong>Successful tool results carry a detached signature in <code>_meta</code>, outside the model’s content.</div>
    </div>
    <div class="diff-pair">
      <div><div class="diff-label">Before</div>${codeBlock(MIGRATE_BEFORE, { copy: false })}</div>
      <div><div class="diff-label">After</div>${codeBlock(MIGRATE_AFTER, { copyLabel: "Copy integration" })}</div>
    </div>
    <p>Bring your own key to keep the same identity across restarts. You can also configure human consent, delegated access and audit trails.</p>
    <div class="after-run"><a href="${CONTEXT7_EXAMPLE_URL}">Context7 example ${externalIcon}</a><a href="${MIGRATE_README_URL}">Migration guide ${externalIcon}</a><a href="${CONSENT_GUIDE_URL}">Require consent ${externalIcon}</a><a href="${DOCS_QUICKSTART_URL}">SDK quickstart ${externalIcon}</a></div>
  </details>`;
}

export function sectionsHome({ rendered, interopSorted, verdicts }) {
  const inVerification = rendered.filter((entry) => entry.conformance?.status === "in-verification").length;
  const verified = rendered.filter((entry) => verdicts.get(entry.slug)?.state === "verified").length;
  return `${hero()}
  ${releaseEvidence()}
  ${quickstart(true)}
  <section class="more">
    <h2>Keep building</h2>
    ${integrate()}
    <a class="fold" href="/verify/">Verify an audit trail in your browser <span>&rarr;</span></a>
    <a class="fold" href="/use-cases/">Explore consent and revocation examples <span>&rarr;</span></a>
    <div class="stats">
      <a href="/builders/"><b>${rendered.length}</b> projects listed</a>
      <a href="/conformance/#implementations"><b>${inVerification}</b> in verification, <b>${verified}</b> verified</a>
      <a href="/standards/"><b>${interopSorted.length}</b> standards mapped</a>
    </div>
  </section>`;
}
