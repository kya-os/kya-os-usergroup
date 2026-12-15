# Contributing

## Add your project to the registry

[Open the listing form](https://builders.kya-os.org/builders/#build-entry) and enter your project name, public HTTPS URL, type and description. The form generates `slug` and `listedAt`. If your source is private, use a homepage or public docs and omit `repo`. You can list a project without a conformance claim.

Choose **Request listing on GitHub** to open a public issue draft containing your JSON. Check that everything is safe to share before submitting it on GitHub. A maintainer reviews requests against the [entry criteria](#entry-review-criteria). An issue does not automatically create a pull request or guarantee a listing. Publishing requires a reviewed pull request with DCO sign-off on every commit.

To submit your own pull request, follow the steps below.

### 1. Fork and branch

Fork [kya-os/kya-os-usergroup](https://github.com/kya-os/kya-os-usergroup) and create a branch.

### 2. Add your entry

Download or copy the JSON from the form into `registry/builders/<slug>.json`. You can also use the [GitHub editor template](README.md#open-your-own-pull-request) or copy the local example and replace every field.

```sh
cp registry/builders/example-builder.json registry/builders/my-project.json
```

Each entry must follow the [builder schema](registry/schema/builder.schema.json).

| Field | Required | Rules |
| --- | --- | --- |
| `name` | yes | 1-80 characters |
| `slug` | yes | 2–40 lowercase letters, digits or hyphens, unique across builders and interop. Use `<slug>.json` as the filename |
| `description` | yes | 280 characters max |
| `homepage` | yes | public HTTPS link to your project or docs |
| `repo` | no | public HTTPS source repository URL |
| `kind` | yes | one of `implementation`, `service`, `template`, `example`, `integration`, `marketplace` (see below) |
| `buildsOn` | no | one or more [KYA-OS dependencies](#choosing-buildson) |
| `standards` | no | interop-registry slugs you exercise; each must exist as `registry/interop/<slug>.json` |
| `conformance` | no | a conformance claim (see below) |
| `probeUrl` | no | `https://` URL of your live MCP endpoint; `service` and `implementation` kinds only (see below) |
| `deploy` | no | one-click deploy targets: `{platform, url}` with platform one of `vercel`, `railway`, `cloudflare`, `docker`, `other` |
| `contact` | no | object with `email` and/or `github` and `press-email` |
| `listedAt` | yes | date added, `YYYY-MM-DD` |

Omit unused fields. The site excludes `example-builder.json` from the directory, so leave the original template in place.

### Choosing `buildsOn`

List only what your project uses directly. You can select more than one option or omit `buildsOn` entirely.

- `kya-os-mcp` for the reference implementation, including the `@kya-os/mcp` package.
- `kya-os-schema` for the published [JSON schemas](https://schema.kya-os.org).
- `spec` for work based directly on the KYA-OS specification, including independent implementations.

An independent verifier can use `"kind": "implementation"` and `"buildsOn": ["spec"]`. Running the conformance suite alone does not make the MCP SDK a dependency.

These choices can overlap. If you use the SDK and also validate data directly against the published schemas, include `"buildsOn": ["kya-os-mcp", "kya-os-schema"]`.

Older listings with `kya-os`, `spec` or both remain valid. The directory shows them once as **KYA-OS specification**. New listings use `spec`.

### Picking your `kind`

Choose the type that best describes what you ship.

- **`implementation`** - you implement the protocol itself (an SDK, a library, an independent verifier).
- **`service`** - you run something live that speaks KYA-OS (a hosted server, a demo endpoint) or hosts KYA-OS artifacts at stable URLs (a schema host, a registry). Include the live URL as `homepage`.
- **`integration`** - you wire KYA-OS into another product or ecosystem.
- **`marketplace`** - you list or distribute KYA-OS-speaking agents/servers.
- **`template`** - you ship a copyable starting point. Add `deploy` targets and the site renders one-click deploy buttons.
- **`example`** - a working demonstration to read and steal from. A pinned repo directory is a fine `homepage`.

### Claiming conformance

A `conformance` block states what you proved against the [pinned vector suite](conformance/README.md):

```json
"conformance": {
  "level": "L1",
  "tier": "core",
  "scope": "subset",
  "categories": ["signed-proof"],
  "suiteVersion": "1.18.0",
  "status": "in-verification",
  "evidenceUrl": "https://github.com/kya-os/kya-os-usergroup/issues/123"
}
```

- Copy `tier` from the starter claim. Suite 1.18.0 accepts `core` (86 cases), `adversarial` (581 additional cases only) and `all` (667 combined). Your protocol level is independent of the tier.
- Set `scope` to `full` only when the entire selected tier passed. Omit `categories` on a full registry entry. For `subset`, list the covered categories in sorted order. Each one must pass every case in that tier.
- Keep pre-tier claims at their original version without a `tier`. Moving to the new release requires a fresh run and submission.
- `status` starts at `self-reported`; it becomes `in-verification` when your [submission issue](https://github.com/kya-os/kya-os-usergroup/issues/new?template=conformance_submission.yml) is open on this repo.
  (Claims already in flight as issues on the spec repo remain valid `evidenceUrl` targets; new submission issues open here.)
- **You never set `verified` yourself.**
  After the program re-runs your suite and posts its verdict on your submission issue, a maintainer triggers the gated issuance workflow (approval-protected; see [conformance/README.md, "Issuance and custody (v1.5)"](conformance/README.md#issuance-and-custody-v15)).
  It signs a W3C credential for exactly what the re-run observed, flips your entry to `verified` with the credential's canonical URL as `attestationUrl`, and opens the issuance PR; when that merges, the site build cryptographically re-verifies your credential on every deploy and renders your claim green and your badge `✓ <claim> verified`.
  A hand-set `verified` cannot pass: the validator requires `attestationUrl` to point at a committed credential whose subject matches your entry, and the build refuses to render unless that credential's signature verifies and its status bits are clean.
- To advance a verified claim (a newer suite, a wider scope), re-attest: set `status` back to `in-verification` with the new claim, move the old `attestationUrl` into `supersedes`, and open a new submission issue.
  The old credential stays live while the re-run happens; the issuance that verifies the new claim revokes it in the same signed run.
- `revoked` is the terminal post-verified status, set only by the program's revocation workflow; the entry keeps `attestationUrl` because the revoked credential and its status-list bit are the public record.
  A suspension (a dispute under review) needs no entry change: the build reads the suspension bit and renders the claim as `under appeal` until it is resolved.
- `evidenceUrl` (optional, strongly recommended) is the public record grounding a non-verified claim - your submission issue or verification thread.
  The site renders `self-reported` and `in-verification` chips as links to it, so put it on the entry as soon as the issue exists.
- Run the suite first: the [conformance starter](conformance/starter/) generates `claim.json` from your implementation’s report and tested commit.

### Proving live enforcement (`probeUrl`)

Add `probeUrl` to a `service` entry and once a day the probe sends one bare JSON-RPC request - no proof, no capability declaration - to that endpoint, committing what the wire answered to [`registry/probes.json`](registry/probes.json) and rendering it dated on the directory: the protocol's own refusal renders as enforcement verified, and unreachable means the probe could not classify the answer.
An endpoint that serves the bare request renders as `open (no proof required)` - stated honestly, never punitively.

### 3. Validate locally

```sh
npm test
```

Run this from the repository root with Node.js 20+ and no dependency install. It validates both registries, builds the site, and runs the badge and conformance tests. Check the generated `workers/badge/generated-allowlist.mjs` and include any changes with your entry.

### 4. Open a pull request

Sign off every commit for the [Developer Certificate of Origin](DCO). Replace `my-project` with your slug.

```sh
git add registry/builders/my-project.json workers/badge/generated-allowlist.mjs
git commit -s -m "feat(registry): list My Project"
```

Push your branch and complete the pull request checklist.

### 5. CI validates

The `validate` workflow runs the same validation and build on your PR.
If a check fails, open its log for details.

### 6. Review and merge

A maintainer reviews your entry against the criteria below and may request changes before merging.

### 7. Auto-deploy

On merge to `main`, the `deploy` workflow re-validates, rebuilds, and publishes the site to Cloudflare Pages.
Your entry appears on the rendered page and in `builders.json` within minutes.

## Entry review criteria

Maintainers check that:

- **Real project.** The entry describes something that exists and demonstrably builds on KYA-OS - not a placeholder, a squat, or an announcement of intent.
- **Working links.** `homepage`, `repo`, and any `deploy` or `attestationUrl` links resolve and point at the described project.
- **Accurate claims.** `standards` slugs match what the project actually exercises, and `conformance` matches the public record (the submission issue or the credential). Overclaiming is grounds for rejection.
- **No trademark abuse.** The name and description do not misappropriate KYA-OS, DIF, or third-party marks, and do not imply endorsement or official status that has not been granted.
- **Accurate description.** The description says what the project does, without spam or unrelated promotion.

Entries that stop meeting the criteria (dead links, abandoned squats, claims that no longer hold) may be removed by maintainers.

## Adding a standards rail (registry/interop/)

Interop entries state, with evidence, how KYA-OS relates to an external standard; they are held to a stricter bar than builder entries because the site presents them as ground truth.
`shipping` and `specified` require an `evidence` URL, a status is never listed above what the evidence shows, and mixed maturity lists the conservative tier with the detail in `notes`.
Expect maintainers to check the evidence link before merging.
`shipping` rows should also carry `implementation`: the URL of the file in the reference implementation (or its npm module) where the behaviour lives, so a developer can go from the row straight to code; the validator accepts only github.com/decentralized-identity/kya-os-mcp and npmjs.com hosts for it.

## Upgrading the vendored verifier (/verify/)

The `/verify/` page runs `@kya-os/mcp`'s audit verifier from committed copies of the npm files under `site/assets/vendor/`, so the page needs no CDN and no install step.
To move it to a new `@kya-os/mcp` release:

1. Edit the pins at the top of `scripts/vendor-verifier.mjs`: `VERIFIER.version`, and in `DEPENDENCIES` the exact `jose`, `zod` and `json-canonicalize` versions to use (each must satisfy the range the new release declares; the script refuses otherwise).
2. Run `node scripts/vendor-verifier.mjs`. It downloads each tarball, refuses any whose sha512 does not match the registry's, and rewrites `site/assets/vendor/` with only the modules the verifier reaches plus each package's license.
3. Run `node scripts/generate-verify-samples.mjs` if the bundle format changed. It re-signs the sample bundle with a fresh throwaway key and refuses to write unless the honest sample passes and the tampered copy fails.
4. Run `npm test`, and commit the vendored tree, the manifest and any new samples together.

CI re-downloads the pinned tarballs on every PR (`node scripts/vendor-verifier.mjs --check`) and fails if a committed file differs from npm, so a hand edit under `site/assets/vendor/` cannot merge.

## Everything else

Changes to the schemas, the validator, the site, the conformance program docs, or the badge worker are welcome as issues or PRs, but expect more discussion than a registry entry - and anything that changes what a listing MEANS goes to the working group first (see [GOVERNANCE.md](GOVERNANCE.md)).
DCO sign-off is required for every contribution.
Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).
