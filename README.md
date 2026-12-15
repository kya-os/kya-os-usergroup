# KYA-OS Usergroup

The community hub for [KYA-OS](https://kya-os.org), the open protocol for verifiable AI-agent identity, delegation, and proof, donated to the [Decentralized Identity Foundation](https://identity.foundation) (DIF).

Explore delegated access on [Builders](https://builders.kya-os.org/) and run the Core suite locally. [Explore the vectors](https://builders.kya-os.org/conformance/#vectors) to compare your own verifier with the expected decisions. Listing a project and submitting a claim are optional.

## Run the site

Use Node.js 20+ for the static site. No dependency install is needed.

```sh
npm test
python3 -m http.server 4873 --bind 127.0.0.1 --directory dist
```

The DIF quickstart on the site runs in a separate repository. Use Node.js 22.12+ and pnpm 10 there.

## The hub

The site renders as seven pages at **builders.kya-os.org**:

| Page | What it shows | Backed by |
| --- | --- | --- |
| `/` | Check four delegation examples in the browser, pick a test scope and copy a reference run | `site/assets/authority.json`, `site/assets/vectors.json` and `site/assets/release-coverage.json` |
| `/builders/` | Browse projects, inspect evidence and prepare a registry entry | `registry/builders/` |
| `/conformance/` | Search Core or Adversarial cases, compare implementations and prepare a claim | DIF index and `registry/builders/` |
| `/verify/` | The audit-trail checker: load a KYA-OS replay bundle, its verification policy and the signers' keys, and the protocol's reference verifier (`@kya-os/mcp`, vendored byte for byte from npm) checks it in the browser, nothing uploaded; plus the same check as a `kya-audit` command and what each report dimension means | `site/assets/vendor/` + `site/assets/verify-samples/` |
| `/standards/` | The standards rails matrix: what KYA-OS provides, carries, and projects onto, every row grounded, dated, and expandable to its evidence | `registry/interop/` |
| `/rails/` | The protocol rails diagram: one identity in, one signed proof, every surface out | static + live rail count |
| `/use-cases/` | The REVOKED flagship and the recipe grid | static |

The design language is the KYA-OS Builders Site handoff: `#0a0a0a` canvas with a fixed dot grid, Space Grotesk display, JetBrains Mono micro-labels, `#00ff88` signal green, and seeded "signed proof" waveforms - computed at BUILD TIME (`site/lib/waveform.mjs`, the same FNV-1a/LCG math as Checkpoint's proof-waveform, emitted as static SVG).
Where an entry has a credential, its wave is seeded by that credential's signature (`proof.proofValue`), so the wave is the credential's signature fingerprint: the directory row and the `/badge/<slug>.svg` you embed draw the same bars, and a reissued credential redraws them.
The overview and conformance routes share `onboarding.css` and load their own `home.css` or `conformance.css` alongside `tokens.css` and `hub.css`. Without JavaScript, the commands, source links, adapter guide and credential evidence remain available. The overview uses four fixed Core examples. It verifies Ed25519 signatures with Web Crypto, checks a two-hop delegation against its parent permissions and reads a signed revocation list from the fixture. Keys come from the pinned DID documents. These checks illustrate the examples only. They do not fetch current status or enforce permissions on a running agent. The trace is illustrative.
The inline script is sha256-pinned in the CSP (`script-src 'self' 'sha256-...'`), and build assertions fail if script and policy drift or if any `dist/ui/` module is not a byte copy of its committed source.
The one other inline element is the `/verify/` page's import map, which points the bare specifiers the verifier imports (`@kya-os/mcp/audit`, `jose`, `zod`, ...) at the vendored files under `/vendor/`; it is pinned by a second CSP hash, and the build fails if it drifts from `site/assets/vendor/manifest.json`.
Typography is self-hosted: the two brand faces (Space Grotesk, JetBrains Mono) ship as committed variable woff2 files under `site/assets/fonts/` with their OFL licenses, copied to `/fonts/` at build time.

Machine-readable mirrors ship next to the pages: [`/builders.json`](https://builders.kya-os.org/builders.json) and [`/interop.json`](https://builders.kya-os.org/interop.json), both with open CORS.

## Updating the vector explorer

The learning path uses a pinned [DIF release](https://github.com/decentralized-identity/kya-os-mcp/releases/tag/v1.29.0). The [registry starter](conformance/starter/) uses the same release. Submit an explicit `core`, `adversarial` or `all` result for your implementation. Keep existing credentials and submission data tied to the suite recorded for each run.

To refresh the index, review the release and update `conformance/starter/scripts/pin.mjs` together with the harness digests, registry and worker policies. Preserve the verification rules for every issued credential. Use a local DIF checkout containing that commit.

```sh
node scripts/index-vectors.mjs /path/to/kya-os-mcp
npm test
```

The generator reads committed blobs, checks file digests and both suite hashes, and verifies the signed homepage examples. It also reads the GitHub Actions coverage report on the MCP release PR. The PR head and release must have the same Git tree. The homepage uses the report’s Lines metric for that release and links to the report, the full vector list and the pinned Python verifier. Run `node scripts/release-coverage.mjs` to compare the saved report with GitHub. Suite watch runs this check daily.

Check the release, counts, example decisions, source links and commands before updating the checksums and expectations in `scripts/__tests__/authority.test.mjs` and `scripts/__tests__/onboarding.test.mjs`. Run the commands from the rendered page against a clean checkout. The site build itself is offline.

## What lives here

- `registry/builders/*.json` - one file per project building on KYA-OS (`registry/schema/builder.schema.json`).
- `registry/interop/*.json` - one file per standards rail, with grounded status and evidence (`registry/schema/interop.schema.json`).
- `conformance/` - the conformance program docs and the [starter template](conformance/starter/) (fold-in of the former conformance-starter repo).
- `workers/badge/` - the Phase B badge worker, taking over `builders.kya-os.org/badge/*` from the static tiers with request-time verification (deployment staged behind key provisioning; see its README for the runbook).
- `site/build-pages.mjs` - renders both registries into the static site. Zero npm dependencies, deterministic output.
- `scripts/validate.mjs` - dependency-free structural validation of both registries, run by CI and by the build.
- `site/assets/vendor/` - the reference audit verifier the `/verify/` page runs: the modules it reaches from the `@kya-os/mcp`, `jose` and `zod` npm tarballs, copied byte for byte by `scripts/vendor-verifier.mjs` after checking each tarball against the registry's integrity, with a `manifest.json` of every file's sha256. Committed, never edited by hand (see CONTRIBUTING.md to upgrade it).

## Get listed

[Add your project](https://builders.kya-os.org/builders/#build-entry) with a name, public HTTPS URL, project type and short description. The form generates the slug and date. If your source is private, link your homepage or public docs and leave the repository blank. A conformance claim is optional.

### Request a listing

Choose **Request listing on GitHub** to open a public issue draft with your JSON. Review the details and submit the issue on GitHub. A maintainer reviews the request. Filing an issue does not open a pull request or guarantee publication.

### Open your own pull request

Download or copy the JSON into `registry/builders/<slug>.json`, or [start from the GitHub editor template](https://github.com/kya-os/kya-os-usergroup/new/main/registry/builders?filename=your-project.json&value=%7B%0A%20%20%22name%22%3A%20%22Your%20Project%22%2C%0A%20%20%22slug%22%3A%20%22your-project%22%2C%0A%20%20%22description%22%3A%20%22One%20or%20two%20sentences%20on%20what%20you%20ship%20on%20KYA-OS.%22%2C%0A%20%20%22homepage%22%3A%20%22https%3A%2F%2Fexample.com%22%2C%0A%20%20%22kind%22%3A%20%22implementation%22%2C%0A%20%20%22listedAt%22%3A%20%22YYYY-MM-DD%22%0A%7D%0A). Replace all placeholders and match the filename to the slug. Run `npm test`, include any changes to `workers/badge/generated-allowlist.mjs` and sign off every commit with `git commit -s`. See the [contribution guide](CONTRIBUTING.md#add-your-project-to-the-registry) for details.

### Add a conformance claim

Run the pinned vector suite (the [starter](conformance/starter/) automates it), open a [conformance submission issue](https://github.com/kya-os/kya-os-usergroup/issues/new?template=conformance_submission.yml) on this repo with your `claim.json`, and add or update your registry entry with the `conformance` block.
The full flow is in [conformance/README.md](conformance/README.md).

## Honest conformance language

The registry renders what an entry proves, nothing more:

- A subset claim always names its categories ("L1 subset (signed-proof)") and never renders as a bare level.
- `verified` renders green only as a link to the verification credential; `in-verification` is amber; `self-reported` is grey.
- Non-verified chips link their public grounding (`conformance.evidenceUrl`, e.g. the submission issue) when the entry carries one, so the middle tiers are auditable too.
- A claim is an attestation of an observed re-run, never a seal of approval, and listing implies no endorsement by the working group (see [GOVERNANCE.md](GOVERNANCE.md)).
- Live verified badges take over `builders.kya-os.org/badge/*` at Phase B of the program.

## Related

- [kya-os.org](https://kya-os.org) - the KYA-OS protocol site and specification.
- [decentralized-identity/kya-os-mcp](https://github.com/decentralized-identity/kya-os-mcp) - the donated core: MCP binding spec, reference implementation, protocol schemas, and the conformance suite.
- [schema.kya-os.org](https://schema.kya-os.org) - the canonical JSON Schema registry for the protocol.
- [DIF Trusted AI Agents Working Group](https://github.com/decentralized-identity/trusted-ai-agents) (TAAWG) - the DIF working group KYA-OS work happens under.

## License

[MIT](LICENSE).
Contributions require [DCO](DCO) sign-off.
