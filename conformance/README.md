# The KYA-OS conformance program

Conformance to KYA-OS is measured, not asserted.
The program attests exactly the bytes it re-runs: your claim pins your git commit and the suite it ran, and an independent re-run of that pin is what earns the credential.
Nothing here hands out titles and nothing here is gatekept - the suite is public, the claim format is public, and every step happens in public issues and pull requests.
What you get is an attestation of an observed re-run, no more and no less.

## Trying the suite first

Start with the [Core quickstart](https://builders.kya-os.org/conformance/#quickstart) to see the reference implementation run. The [DIF harness](https://github.com/decentralized-identity/kya-os-mcp/blob/main/CONFORMANCE.md) supports Core, the additional Adversarial cases and the combined run. For a registry submission, use this repository’s [starter](./starter/) with your own implementation. Its claim includes the exact suite version, hash and code commit tested.

## What conformance means

The requirements live in [CONFORMANCE.md](https://github.com/decentralized-identity/kya-os-mcp/blob/main/CONFORMANCE.md) on the spec repo, split into three levels:

- **L1 - core crypto**: Ed25519/`did:key`, RFC 8785 JCS hashing, EdDSA JWS sign and verify.
- **L2 - full session**: handshake, nonce and skew rules, detached proofs over request/response hashes.
- **L3 - full delegation**: delegation chains, attenuation invariants, revocation.

The [DIF release manifest](https://github.com/decentralized-identity/kya-os-mcp/blob/2aa9ea5974afd85b515e6593490ccaab7d56173f/conformance/SUITE-MANIFEST.json) pins suite `1.18.0`, 667 vectors across twelve categories. The [starter](./starter/) verifies the release commit, downloaded files and two hashes.

| Tier | Required cases for full scope | Hash recorded as `suite.vectorSetHash` |
| --- | ---: | --- |
| `core` | 86 | `sha256:a3e8668c53c4f1e2b14f5f08f5daa843b2a56e75ee8a6b23be6a9f8698dd9bf5` |
| `adversarial` | 581 | Full hash, with the excluded Core hash recorded as `suite.coreVectorSetHash` |
| `all` | 667 | `sha256:2203c5d0cf559bde05084d8eefbcd7cc82ff0f8df09435318e2161084b7c2463` |

The Adversarial tier contains the additional cases only. The full hardening target requires `all` with full scope. A subset includes every case in its named categories within the selected tier. Protocol levels remain independent of test coverage.

## The claim flow

1. **Run the suite.**
   Run the starter categories your implementation covers and produce a `report.json`. Name the categories for a subset claim.
   The [starter](./starter/) automates fetch, hash-verify, run, and report through either door: the TypeScript adapter, or bring-your-own-harness in any language.
2. **Submit the claim.**
   `npm run claim` merges your report, package metadata, git commit, and the verified suite pin into a `claim.json`.
   Open a [conformance submission issue](https://github.com/kya-os/kya-os-usergroup/issues/new?template=conformance_submission.yml) on this repository - the registry your claim ends up in - and attach it.
   Claims already in flight on the spec repo (such as [kya-os-mcp#149](https://github.com/decentralized-identity/kya-os-mcp/issues/149)) remain valid: the program reads both, new submissions come here.
3. **Independent re-run.**
   A reviewer reproduces the run at the exact commit and checks the report against the selected tier. See [Review a submission](#review-a-submission).
4. **Credential + badge.**
   A verified claim gets a signed W3C VC 2.0 credential at a canonical URL (`https://builders.kya-os.org/credentials/<id>.json`); your registry entry's `conformance.attestationUrl` points at it, the site build cryptographically re-verifies it on every deploy, and only then renders the claim green.
   The issuance mechanics and key custody live in [Issuance and custody (v1.5)](#issuance-and-custody-v15) below.
   Phase B upgrades the badge URLs from build-time to request-time verification (see [`workers/badge/`](../workers/badge/)).

Honesty rules, enforced by the registry validator and the site build:

- A subset run is always labeled a subset with its categories; it never renders as a bare level.
- `verified` renders only with the credential link.
- Everything else renders as what it is: `in-verification` amber, `self-reported` grey.

## Review a submission

Download the submitted `claim.json`. Review the posted instructions, dependencies and adapter. Reproduce them in an isolated checkout at the claimed commit without signing credentials or privileged tokens. Verify how the adapter obtains its decisions and required report fields. From a trusted checkout of this registry, compare the independently generated report against the claim and the proposed `in-verification` entry.

```sh
node scripts/check-submission.mjs --slug example-implementation \
  --claim /path/to/submitted/claim.json --rerun /path/to/independent/report.json \
  --commit "$(git -C /path/to/independent rev-parse HEAD)"
```

The checker reads local JSON and runs no submitted code. It checks the commit, identity, tier, level, hashes, categories and actual results against the reviewed catalog. A match alone cannot prove who produced the report. Publish the rerun commands and verdict on the submission issue. For a successful review, choose the exact combined scope in the protected issuance workflow, for example `core/subset` or `all/full`. Enter categories only for subsets.

Tiered claims use `kya-os-conformance-claim@v2` and [attestation v2](../registry/credentials/schema/attestation-v2.json). The v2 credential ID binds the tested commit, tier and digest or digest pair. Repeating the same claim at the same commit yields the same ID. Testing a new commit allows re-attestation within the same tier and suite. The suite count describes the selected inventory. A subset attests only its named categories.

### Pre-tier submissions

Keep earlier claims, issues and [v1 credentials](../registry/credentials/schema/attestation-v1.json) at the versions they recorded. They carry no tier. Use the original starter and pinned reviewer process for those submissions. The workflow retains `full` and `subset` for pending suite 1.13.0 claims (208 cases). The tiered checker covers v2 only. Never add a tier retroactively. To move an earlier credential to the new suite, follow the re-attestation instructions below.

## Issuance and custody (v1.5)

### The model

Issuance is a locked workflow behind a human gate.
The program's three Ed25519 keys live only as GitHub **environment secrets** in a protected environment named `conformance-issuance`: K-issuer signs credentials, K-status signs the revocation and suspension status lists (a separate key on purpose, so a stolen issuer key can never clear its own revocation bits), and K-log is reserved for the Phase C transparency log.
Their public halves are committed at [`registry/keys/program-keys.json`](../registry/keys/program-keys.json) and published as `did:web:builders.kya-os.org` at `/.well-known/did.json`.
After the one-time setup below, the private keys never touch a laptop again.

Approving the workflow run is the human act of issuance.
Running [`issue-credential.yml`](../.github/workflows/issue-credential.yml) blocks until the environment's required reviewer(s) approve it; the locked script then validates every input against the registry entry, signs the credential and both status lists, re-verifies everything (including a full site build, which is itself a cryptographic verifier), and opens a PR.
That PR is the auditable issuance record; merging deploys.
The script refuses to sign on any mismatch: unprovisioned keys, a private key whose public half is not committed, an entry that is not `in-verification`, or a claim that differs from the entry in level, tier, scope or categories.
[`revoke-credential.yml`](../.github/workflows/revoke-credential.yml) runs the same gate for revocation (terminal), suspension (renders "under appeal"), and unsuspension.

A verified claim advances by re-attestation, not by editing the credential.
The entry goes back to `in-verification` with the new claim and names its current credential in `supersedes`, which keeps that credential live and linked while the program re-runs.
The issuance that verifies the new claim sets the superseded credential's revocation bit in the same signed status-list rebuild, so one entry never has two live credentials, and a live credential is never left without an entry.
The issuance PR records the supersession; `verify-credential.mjs` answers `REVOKED` for the old credential from then on.

Until real keys exist, `program-keys.json` carries an `unprovisioned` sentinel and everything fails closed on it: the build refuses any credential or verified entry, no `did.json` is emitted, the verifier answers `INVALID`, and nothing anywhere renders green.

### Maintainer setup (one time)

1. Create the environment: repo Settings -> Environments -> New environment -> name it exactly `conformance-issuance`.
2. Add required reviewers: start with one (yourself is fine - it is an auditable pause, honestly described in the threat note below).
   At charter, add a second reviewer and enable "Prevent self-review": that is the settings-only upgrade to true two-person control, zero code changes.
3. On a trusted machine, run the offline ceremony: `node scripts/generate-program-keys.mjs` (no network I/O; generates all three keypairs).
4. Paste the three printed private keys into the environment's secrets (Environment secrets, not repository secrets): `K_ISSUER_PRIVATE`, `K_STATUS_PRIVATE`, `K_LOG_PRIVATE`.
5. Delete your terminal scrollback and shell history.
   The private keys now exist only inside the environment.
6. Commit the public key file the ceremony wrote (`registry/keys/program-keys.json`) via PR.
   When it merges, the site starts serving `/.well-known/did.json` and issuance is live.
7. Sanity check: `npm test` is green, and `node scripts/verify-credential.mjs` on any later credential answers `VERIFIED`.

### Upgrade path

- **Reviewers**: one required reviewer today; two plus prevent-self-review at charter (settings only, see step 2).
- **Custody**: the environment-secret model is deliberately the simplest thing that keeps keys out of laptops and puts a human approval and a public PR around every signature.
  A chartered working group can move the same public keys to WG-held custody or an HSM without changing the credential format: the verification method is `did:web`, so custody is an implementation detail behind the DID document.
- **Rotation**: supported by design - generate a new keypair, append its public half to `program-keys.json` with the next id (`conformance-<purpose>-2`) and a fresh `createdAt`, swap the environment secret, and keep the old public key in the file until every credential signed under it is reissued.
  `node scripts/generate-program-keys.mjs --rotate` prints the full procedure.

### Verify it yourself

Every credential is verifiable offline against the public keys committed in this repo - you trust git history and the review gates around it, not the site:

```bash
git clone --depth 1 https://github.com/kya-os/kya-os-usergroup && cd kya-os-usergroup
curl -s https://builders.kya-os.org/credentials/<id>.json | node scripts/verify-credential.mjs -
```

The verdict JSON reports `VERIFIED`, `SUSPENDED`, `REVOKED`, or `INVALID` (exit codes 0, 2, 3, 1) with per-check detail: schema (including the deliberate absence of `validUntil` - a credential asserts a test result at a pinned suite version and code digest, and currency is judged against the suite manifest, not a clock), proof (against the committed issuer key), and status (both signed lists, verified before any bit is read).

The proof is a standard `eddsa-jcs-2022` Data Integrity proof as [VC Data Integrity EdDSA Cryptosuites v1.0](https://www.w3.org/TR/vc-di-eddsa/#eddsa-jcs-2022) defines it.
It carries the `@context` it was signed over, so any verifier that implements that specification can check a credential's signature against the issuer key the proof names, not only `verify-credential.mjs`.
The published schema has required `proof.@context` since November 2026 (issue #52); credentials committed before then gained it in place, their signatures unchanged, because the signer had always signed over it.

Copies from either side of that change do not mix.
Once the status lists served after it are live, a copy of `scripts/verify-credential.mjs` from before it answers `INVALID` for every credential, those issued before it included.
It refuses any credential or status list whose proof carries an `@context` (`proof: unexpected property "@context"`).
A credential downloaded before it fails the current verifier with `proof: "@context" is required`.
Pull this repository and fetch your credential again.
For up to an hour after the change's Pages deploy, an edge may still serve a status list from before it beside a credential from after it, so an online check in that hour may answer `INVALID` and should be retried.

### Threat note, honestly

A GitHub org admin who compromises the org can add themselves as an environment reviewer, or remove the protection, and trigger a signing run.
The design does not pretend otherwise; it bounds the blast radius instead:

- **Publication in git**: a signature only reaches anyone through a public PR on this repository, every issuance names its verdict thread, and the workflow approval log records who approved what.
  A forged credential that never lands on `main` verifies against the keys but is served nowhere and linked by no entry; the build refuses orphan credentials that are not revoked.
- **Revocation**: the status lists are signed by a separate key and re-signed through the same gated workflow, so a discovered forgery is revocable in one PR.
- **Two keys, one relationship**: `did.json` lists the issuer and status keys under `assertionMethod`, because a status list is a credential too, so a verifier outside the program accepts either key on a credential.
  The program's own verifiers keep the keys apart: the site build, the badge worker, and `scripts/verify-credential.mjs` accept a credential only from an issuer key and a status list only from a status key.
  The status key therefore needs the same custody as the issuer key.
  If it is ever suspected compromised, the PR that re-signs both lists under a new status key also drops the old key's public half from `program-keys.json`, since the lists are all it signs.
- **Semantics**: a credential asserts one observed test result, nothing more - not an endorsement, not an audit, not a warranty.
  The worst a stolen key can mint is a false test report with a public paper trail.
- **What one reviewer does and does not give you**: with a single required reviewer, the gate is an auditable pause plus GitHub's approval record, not two-person control; the settings-only upgrade at charter closes that gap.

## Quickstart

```bash
git clone --depth 1 https://github.com/kya-os/kya-os-usergroup
cp -r kya-os-usergroup/conformance/starter my-kya-conformance
cd my-kya-conformance && npm ci && npm run fetch-suite
```

Follow the [starter guide](./starter/README.md) to connect your code, run a tier and prepare a claim.

## About the nested workflow

`starter/.github/workflows/conformance.yml` is part of the template you copy.
Inside this repository it is **inert**: GitHub Actions only reads workflows from the repo-root `.github/` directory, so a workflow file nested under `conformance/starter/` never runs here.
It activates in your copy, where it sits at the repo root.
