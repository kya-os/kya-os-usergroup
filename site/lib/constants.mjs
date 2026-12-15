/**
 * Site-wide constants for the community hub build: canonical URLs, the
 * pinned conformance suite, and the prefilled "Add your project" link.
 * Everything here is data, not behavior - renderers import from this file
 * so a URL or suite pin changes in exactly one place.
 */
import { PIN } from "../../conformance/starter/scripts/pin.mjs";
import { newEntryUrl } from "../../scripts/lib/builder-entry.mjs";

export const ORIGIN = "https://builders.kya-os.org";
export const SITE_URL = "https://kya-os.org";
export const MCP_REPO_URL = "https://github.com/decentralized-identity/kya-os-mcp";
export const REPO_URL = "https://github.com/kya-os/kya-os-usergroup";
export const DIF_URL = "https://identity.foundation";
export const TEMPLATE_SLUG = "example-builder";

export const CONFORMANCE_MD_URL = `${MCP_REPO_URL}/blob/main/CONFORMANCE.md`;
export const ENTITY_CARD_URL = `${MCP_REPO_URL}/blob/main/SPEC-ENTITY-CARD.md`;
export const MIGRATE_README_URL = `${MCP_REPO_URL}#migrate-any-mcp-server-in-2-lines`;
export const DOCS_QUICKSTART_URL = `${SITE_URL}/mcp/docs/getting-started/quickstart`;
// Conformance submissions open HERE - the community repo that carries the
// registry - via .github/ISSUE_TEMPLATE/conformance_submission.yml. Claims
// already in flight on the spec repo remain valid; see conformance/README.md.
export const SUBMISSION_ISSUE_URL = `${REPO_URL}/issues/new?template=conformance_submission.yml`;
// The badge's operating detail (tiers, cache bound, deploy status), kept off
// the conformance page and linked from its badge section.
export const BADGE_WORKER_DOC_URL = `${REPO_URL}/blob/main/docs/BADGE-WORKER.md`;
export const REVOKED_TREE_URL = `${MCP_REPO_URL}/tree/main/examples/revoked`;
export const REVOKED_README_URL = `${MCP_REPO_URL}/blob/main/examples/revoked/README.md`;
// The README's own 3-minute video link (examples/revoked/README.md line 9).
export const REVOKED_VIDEO_URL = "https://www.loom.com/share/f32b82a292f14a6c952dba3a0a246e45";
// The real MCP server (Context7) migrated with exactly the two lines the
// integration example shows - the README's own pointer.
export const CONTEXT7_EXAMPLE_URL = `${MCP_REPO_URL}/tree/main/examples/context7-with-kya-os`;
// The README's next step after the two lines: per-tool consent gating.
export const CONSENT_GUIDE_URL = "https://github.com/decentralized-identity/kya-os-mcp#protect-tools-with-human-consent";
export const PLAYGROUND_URL = `${SITE_URL}/mcp/playground`;
// The live proof console on the protocol site: try a signed request against
// the demo server without running anything.
export const PLAYGROUND_PROOF_URL = `${PLAYGROUND_URL}/proof`;
export const DEMO_MCP_URL = "https://demo-mcp.kya-os.ai/mcp";
export const STARTER_URL = `${REPO_URL}/tree/main/conformance/starter`;
// Workflows still accept pending pre-tier claims at their original pin.
export const LEGACY_SUITE = {
  commit: "3b32d94fdde650c85f7a6073dd988be97a9752a3",
  version: "1.13.0",
  vectors: 208,
  // The nine categories of the 16 vector files conformance/SUITE-MANIFEST.json
  // pins; a category can span several files (conformance/README.md: "208
  // vectors across nine categories").
  categories: 9,
  vectorSetHash: "sha256:e43d1dda1b429c4d08f5f376d6a0ee3952fed53af855978d6dd278145f571633",
};

export const SUITE = {
  ...PIN,
  version: PIN.suiteVersion,
  vectors: PIN.vectorCount,
  categories: 12,
};

export const AUTHORITY_SCENARIOS = [
  ["Read access", "delegation-chain/valid-two-hop-attenuated"],
  ["Admin access", "delegation-chain/scope-widening"],
  ["Revoked", "status-list/revoked-credential"],
  ["Tampered", "delegation-chain/tampered-signature"],
];

export const TITLE = "KYA-OS Builders";
export const DESCRIPTION =
  "Verify an agent’s authority. Try four examples of delegated access, run the KYA-OS Core tests and test your own verifier.";

// Minimal listing template for the GitHub editor and the no-JS fallback.
// Optional dependencies, contact and repository require explicit input.
export const ENTRY_TEMPLATE = {
  name: "Your Project",
  slug: "your-project",
  description: "One or two sentences on what you ship on KYA-OS.",
  homepage: "https://example.com",
  kind: "implementation",
  listedAt: "YYYY-MM-DD",
};
export const ADD_PROJECT_URL = newEntryUrl(REPO_URL, ENTRY_TEMPLATE);

// The copy-to-agent prompts: curated onboarding prompts a visitor hands to
// their coding agent. Each renders as BOTH the copy button's payload and its
// no-JS <details> fallback (the button copies from the fallback's DOM node,
// and lib/assertions.mjs asserts the rendered pair carries exactly these
// bytes). The claim prompt uses the same pin as the starter guide.
export const PROMPTS = [
  {
    id: "prompt-join-registry",
    text:
      `Prepare a KYA-OS directory entry using ${REPO_URL}/blob/main/CONTRIBUTING.md and the example in registry/builders. Ask me for missing project details. Create registry/builders/<slug>.json, run npm test and show me the diff. Leave conformance out unless I provide a report and its exact scope. Include a DCO sign-off on any commit.`,
  },
  {
    id: "prompt-prove-conformance",
    text:
      `Follow ${STARTER_URL} to test my implementation against suite ${SUITE.version}. Start with --tier core (${SUITE.coreVectorCount} cases) unless I request adversarial or all. Show me the tested commit, mismatches, skipped categories and proposed scope. For a passing report, prepare claim.json with the matching tier and include reproduction commands for the submission form.`,
  },
  {
    id: "prompt-run-revoked",
    text:
      "Show me KYA-OS in action: clone https://github.com/decentralized-identity/kya-os-mcp and run the examples/revoked demo (the on-chain revocation kill switch), then explain how the per-request proof, delegation chain, and status list interact, and scaffold a minimal verifier for my stack using @kya-os/mcp.",
  },
];
