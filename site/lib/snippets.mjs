/**
 * The site's code snippets as data. Every block of code a page shows (and a
 * visitor may copy) is defined here once, so the visible highlighted block,
 * the hidden raw <pre> a copy button reads, and this constant can be
 * asserted equal on the finished bytes (lib/checks.mjs - the same parity
 * contract the copy-to-agent prompts have).
 *
 * PARITY SOURCE: the reference implementation, decentralized-identity/
 * kya-os-mcp at origin/main. The migration lines come from its README
 * section "Migrate any MCP server in 2 lines". Every export name and
 * import path in the other snippets exists in that tree.
 *
 * Shape: `lines` is [[text, added]] for highlighted TypeScript (added lines
 * render with the diff gutter); `text` is a plain snippet. snippetText()
 * gives the clipboard bytes for either.
 */
import { commands, tiers } from "./suite.mjs";
import { ENTRY_TEMPLATE, ORIGIN } from "./constants.mjs";
import { VERIFIER_PACKAGE } from "./vendor.mjs";

/** The two highlighted lines are the only change to the existing server. */
export const MIGRATE_AFTER = {
  id: "migrate-code",
  lines: [
    ["import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';", false],
    ["import { withKyaOs, NodeCryptoProvider } from '@kya-os/mcp';", true],
    ["", false],
    ["const server = new McpServer({ name: 'my-server', version: '1.0.0' });", false],
    ["await withKyaOs(server, { crypto: new NodeCryptoProvider() });", true],
    ["", false],
    ["server.registerTool('greet', { description: 'Say hello' },", false],
    ["  async () => ({ content: [{ type: 'text', text: 'Hello!' }] })", false],
    [");", false],
  ],
};

export const MIGRATE_BEFORE = {
  id: "migrate-before",
  lines: MIGRATE_AFTER.lines.filter(([, added]) => !added),
};

/**
 * The entry template: what the builders page's entry builder shows before a
 * field is typed (the live preview replaces it as the visitor types) and
 * what the no-JS <details> fallback carries.
 */
export const ENTRY_PREVIEW = { id: "entry-preview", text: JSON.stringify(ENTRY_TEMPLATE, null, 2) };

/**
 * The README embed for a badge: the real /badge/<slug>.svg path the build
 * emits (lib/badge.mjs) and the worker serves, linking the directory row.
 * "your-slug" is the placeholder the badge preview fills in.
 */
export const BADGE_EMBED_SLUG = "your-slug";
export const BADGE_EMBED = {
  id: "badge-embed",
  text: `[![KYA-OS conformance](${ORIGIN}/badge/${BADGE_EMBED_SLUG}.svg)](${ORIGIN}/builders/#${BADGE_EMBED_SLUG})`,
};

/**
 * The four discovery projections of one Entity Card. Every export is real:
 * src/card/emit.ts in the reference tree, published on the
 * `@kya-os/mcp/card` subpath (package.json exports["./card"]); the minimal
 * card is exactly what EntityCardSchema requires (id, entityType, name),
 * and entityType 'agent' is the only type toA2AExtension accepts.
 */
export const CARD_PROJECTIONS = {
  id: "card-projections",
  lines: [
    ["import {", false],
    ["  toServerCardMeta, toCatalogEntry, toA2AExtension, toAgentFacts, type EntityCard,", false],
    ["} from '@kya-os/mcp/card';", false],
    ["", false],
    ["// 1. Define the Entity Card once", false],
    ["const card: EntityCard = {", false],
    ["  id: 'did:web:agents.example.com:my-agent',", false],
    ["  entityType: 'agent',", false],
    ["  name: 'my-agent',", false],
    ["};", false],
    ["", false],
    ["// 2. Project it onto each rail", false],
    ["toServerCardMeta(card); // server.json _meta block", false],
    ["toCatalogEntry(card);   // catalog.json entry, always by reference", false],
    ["toA2AExtension(card);   // A2A AgentCard extensions[] item", false],
    ["toAgentFacts(card);     // NANDA AgentFacts JSON-LD", false],
  ],
};

/**
 * REVOKED, the 60-second path: the three commands verbatim from
 * examples/revoked/README.md lines 18-20 ("Try it in 60 seconds"), and the
 * expected output the README prints at lines 26-30 (rendered, never copied:
 * the number is the README's own elapsedMs, not a promise).
 */
export const REVOKED_VERIFY = {
  id: "revoked-verify",
  lines: [
    ["cd examples/revoked", false],
    ["npm install", false],
    ["npm run verify:once", false],
  ],
};
export const REVOKED_VERDICT = {
  id: "revoked-verdict",
  lines: [
    ["{", false],
    ['  "verdict": "CREDENTIAL_REVOKED",', false],
    ['  "checks": { "basicValid": true, "signatureValid": true, "statusValid": false },', false],
    ['  "elapsedMs": 828', false],
    ["}", false],
  ],
};

/**
 * The consent gate, verbatim from the reference README section "Protect
 * tools with human consent" (README.md lines 96-102): wrapWithDelegation and
 * wrapWithProof come from the root `@kya-os/mcp` package, not a subpath.
 */
export const CONSENT_GATE = {
  id: "consent-gate",
  lines: [
    ["const checkout = kyaos.wrapWithDelegation(", false],
    ["  'checkout',", false],
    ["  { scopeId: 'cart:write', consentUrl: 'https://example.com/consent' },", false],
    ["  kyaos.wrapWithProof('checkout', async (args) => ({", false],
    ["    content: [{ type: 'text', text: `Order placed: ${args.item}` }],", false],
    ["  })),", false],
    [");", false],
  ],
};

/**
 * A ToolProtection, verbatim from examples/consent-persistence/scripts/
 * scenario-cross-instance.ts lines 102-105 (the function body's two-space
 * indent dropped, nothing else touched): a real binding of the `oauth`
 * requirement type to a tool, as src/authz/requirement.ts defines the
 * shape. The `as const` is the file's own.
 */
export const CONSENT_PROTECTION = {
  id: "consent-protection",
  lines: [
    ["const protection = {", false],
    ["  toolName: 'vault.read',", false],
    ["  requirement: { type: 'oauth' as const, provider: 'generic-oidc', requiredScopes: ['vault:read'] },", false],
    ["};", false],
  ],
};

/**
 * The /verify/ page's run-it-yourself command: the reference CLI at exactly
 * the version the page vendors (site/assets/vendor/manifest.json), so the
 * command and the in-browser check always run the same verifier. The CLI
 * refuses to run without --policy and --keys: a bundle cannot vouch for itself.
 */
export const AUDIT_VERIFY_CLI = {
  id: "audit-verify-cli",
  language: "shell",
  lines: [
    [`npx -p @kya-os/mcp@${VERIFIER_PACKAGE.version} kya-audit verify bundle.json \\`, false],
    ["  --policy policy.json --keys keys.json", false],
  ],
};

// A deliberately small comparison. Only the selected did:key cases run.
export const CHECK_KEY = {
  id: "check-key",
  text: `import { loadVectors, filterVectorsByTier } from "./conformance/loader.js";
import { acceptsDidKey } from "./my-resolver.js";

const core = filterVectorsByTier(loadVectors(), "core");
const keys = core.filter(v => v.category === "did-key-resolution");
if (!keys.length) throw new Error("No DID key cases found");

for (const { id, input, expected } of keys) {
  const { did } = input as { did: string };
  const accepted = await acceptsDidKey(did);
  if (typeof accepted !== "boolean") throw new Error(id);
  const actual = accepted ? "pass" : "fail";
  console.log(id, { expected, actual });
  if (actual !== expected) process.exitCode = 1;
}`,
};

export const STARTER_RUNS = tiers.map(({ flag }) => ({
  id: `starter-${flag}`,
  text: `npm run conformance -- --tier ${flag}`,
}));

export const SNIPPETS = [...commands, ...STARTER_RUNS, CHECK_KEY, MIGRATE_BEFORE, MIGRATE_AFTER, ENTRY_PREVIEW, BADGE_EMBED, CARD_PROJECTIONS, REVOKED_VERIFY, REVOKED_VERDICT, CONSENT_GATE, CONSENT_PROTECTION, AUDIT_VERIFY_CLI];

/** The plain-text bytes of a snippet: what the clipboard receives. */
export function snippetText(snippet) {
  return snippet.text ?? snippet.lines.map(([text]) => text).join("\n");
}

export function snippetById(id) {
  return SNIPPETS.find((snippet) => snippet.id === id);
}
