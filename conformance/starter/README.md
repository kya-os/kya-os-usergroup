# KYA-OS conformance starter

Test your implementation against [DIF release v1.29.0](https://github.com/decentralized-identity/kya-os-mcp/tree/2aa9ea5974afd85b515e6593490ccaab7d56173f/conformance), suite 1.18.0 (667 vectors). Start with Core, then add coverage as your implementation grows. A test passes when your decision matches the expected outcome. Rejecting a tampered proof is a passing test.

| Run | Cases | What a complete run demonstrates |
| --- | ---: | --- |
| `npm run conformance -- --tier core` | 86 | Core behavior across nine categories, including essential rejections |
| `npm run conformance -- --tier adversarial` | 581 | Only the additional cases outside Core |
| `npm run conformance -- --tier all` | 667 | Both tiers together, covering all twelve categories |

Only a complete `all` run demonstrates the full hardening target. The separate reference overlays, generated cards and Python cross-check do not count toward these totals.

## 1. Install the standalone starter

Use Node.js 20 or later, npm and Git. Copy [the starter directory](https://github.com/kya-os/kya-os-usergroup/tree/main/conformance/starter) into a repository whose history will contain your adapter and reproducible implementation.

```sh
git clone --depth 1 https://github.com/kya-os/kya-os-usergroup
cp -R kya-os-usergroup/conformance/starter my-kya-conformance
cd my-kya-conformance
git init
npm ci
npm run fetch-suite
```

Set your implementation name and version in `package.json`, update the lockfile and configure the public repository URL as Git origin. If you already use Git, keep your existing history. The fetch downloads pinned files into `suite/` and checks them against the [DIF manifest](https://github.com/decentralized-identity/kya-os-mcp/blob/2aa9ea5974afd85b515e6593490ccaab7d56173f/conformance/SUITE-MANIFEST.json).

## 2. Connect your own code

**TypeScript.** Implement one method in [src/adapter.ts](./src/adapter.ts). A good first target is `resolveDidKey`. In Core, resolve the valid key and reject the malformed key and the wrong method. Return `{ outcome: 'pass' }` for acceptance or `{ outcome: 'fail' }` for rejection. Supply the required report fields for cases with `expectedReport`. An exception from an implemented method counts as an error.

**Other languages.** Read `suite/vectors/*.json`, apply the tier selection and write `report.json` using the [report contract and three-case example](./examples/report.contract.md). For an independent reference check, run `python3 suite/verify.py --tier core`. The Python verifier groups checks. Your claim must use results from your own implementation.

Commit your implementation and adapter with a DCO sign-off before the final run. Make the tested commit available to reviewers. From a clean checkout, run the desired command from the table above. For example, with just the key resolver implemented, Core should report 3 matches and 83 skips.

- An untouched template exits with code 3 until you implement a selected category. A mismatch exits with code 1. Inspect the failing ID in the [vector explorer](https://builders.kya-os.org/conformance/#vectors).
- Every case in each claimed category must run. The starter marks wholly unimplemented categories as skipped. It refuses incomplete categories and runs that executed nothing.
- Each starter run replaces the local report and clears the prior generated claim. Save a copy outside the project before changing tiers.

## 3. Prepare a claim

Replace the sample URL with your registry entry’s HTTPS homepage or repository URL. Set the [Protocol Core level](https://github.com/decentralized-identity/kya-os-mcp/blob/2aa9ea5974afd85b515e6593490ccaab7d56173f/CONFORMANCE.md) to the capabilities you actually implement. A test tier alone cannot determine L1, L2 or L3.

```sh
npm run conformance -- --tier core
npm run claim -- --tier core --subject https://example.org --level L1
```

For a custom harness, substitute your own report-producing command for the first line. The claim command uses `report.tier` when present. You can also pass `--tier` or set `CLAIM_TIER`. Explicit values must agree. Use `--repo` if the origin does not identify the public repository. The command refuses a dirty Git tree, stale suite data and incomplete or inconsistent evidence.

The `kya-os-conformance-claim@v2` file records the tested commit, implementation, tier, coverage, suite identity and report. A `full` scope means all cases in the chosen tier passed. A `subset` names only the complete categories tested. The optional `--scope` flag checks that derived scope. The report's `passed` count gives the executed matches. The suite's `vectorCount` gives the size of the selected tier.

## 4. Request an independent rerun

[Open a submission](https://github.com/kya-os/kya-os-usergroup/issues/new?template=conformance_submission.yml). Attach `claim.json` or link to the complete file at an immutable public URL. Include your setup and run commands with the selected tier. Review the file for private information first.

Update your [directory entry](https://github.com/kya-os/kya-os-usergroup/blob/main/CONTRIBUTING.md#claiming-conformance) with the matching level, tier, scope, suite version and issue link. Include sorted categories only for a subset. The program independently reruns the implementation before issuing a credential. Existing pre-tier claims retain their original version and coverage.

## Reproduce the pin

[The release pin](./scripts/pin.mjs) binds the harness, Core ID list and manifest to commit `2aa9ea5974afd85b515e6593490ccaab7d56173f`. The verifier recomputes both published digests from the downloaded bytes. Fetching the suite needs no GitHub token. When updating the pin, run `node scripts/index-vectors.mjs /path/to/kya-os-mcp` from the usergroup repository root to check the Python module list against that commit.

| Used for | SHA-256 digest |
| --- | --- |
| Core | `sha256:a3e8668c53c4f1e2b14f5f08f5daa843b2a56e75ee8a6b23be6a9f8698dd9bf5` |
| Full | `sha256:2203c5d0cf559bde05084d8eefbcd7cc82ff0f8df09435318e2161084b7c2463` |

Core hashes the sorted ID and canonical vector digest pairs. Full hashes sorted filename and raw file digest pairs. The Adversarial selection is the full set minus Core, so it records both digests. The full hash is `suite.vectorSetHash` and the excluded Core hash is `suite.coreVectorSetHash` for that selection.

## Continuous integration

The [standalone workflow](./.github/workflows/conformance.yml) uses Core by default. Choose a tier on manual dispatch or configure `CLAIM_TIER` for pushes. Set repository variables `CLAIM_SUBJECT` and `CLAIM_LEVEL` to generate claims after a passing run. Set `CLAIM_SCOPE` to `full` to require complete coverage, or `REPORT_EXPECTED` to `true` to fail on an untouched adapter. Review the job summary and download the generated artifacts. Review the workflow before enabling it in your own repository.

Contributions use a [DCO sign-off](./CONTRIBUTING.md).
