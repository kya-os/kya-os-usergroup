# Writing a conformance report

Run `npm run fetch-suite` first. For each selected fixture, pass its `input` to your implementation. Write the results to `report.json` at the starter root. You can use any language. The same checks apply to TypeScript and independently produced reports.

## Select a tier

Read `suite/vectors/*.json`. Each file has a `category` and a `vectors` array. A vector without a category inherits the file’s category. Use the IDs in `suite/core-tier.json` to select cases.

| `tier` | Cases | Inventory | Hash in `claim.json` |
| --- | --- | ---: | --- |
| `core` | Listed Core IDs | 86 | Core hash |
| `adversarial` | Every normative ID outside Core | 581 | Full hash and `coreVectorSetHash` |
| `all` | Every normative ID | 667 | Full hash |

Reference overlays are outside the claim. The additional 581 cases alone do not establish that Core passed.

## Report fields

| Field | Required value |
| --- | --- |
| `adapter` | A nonempty name for the implementation under test. |
| `tier` | `core`, `adversarial` or `all`. Match any `--tier` or `CLAIM_TIER` value. |
| `total` | Number of rows in `results`, including skipped rows. |
| `passed` | Number of rows with `ok: true`. |
| `skipped` | Number of rows with `actual: "skipped"`. May be omitted when zero. |
| `failed` | `total - passed - skipped`. |
| `allMatched` | `true` exactly when `failed` is zero. |
| `results` | One row per vector included in the report. |

The DIF runner itself omits `tier`. Pass it with `npm run claim -- --tier adversarial ...` or set `CLAIM_TIER`. Without an explicit tier, the starter assumes Core unless the report contains as many rows as the entire normative suite. Every ID still has to match the selected inventory. Earlier submissions retain their original claim format and pin.

## Result fields

- Copy each fixture’s `id`, `category`, `description` and `expected` exactly. Include each ID only once.
- Use `actual: "pass"` for acceptance, `"fail"` for rejection, `"error"` for an exception and `"skipped"` for an unimplemented category. The optional `detail` is a string.
- Set `ok: true` only if the decision and all required report fields match. Correctly rejecting a malformed input counts as a pass. An exception always fails the case. A skipped row has `ok: false`.
- For fixtures with `expectedReport`, reproduce the comparisons in [the DIF runner](https://github.com/decentralized-identity/kya-os-mcp/blob/2aa9ea5974afd85b515e6593490ccaab7d56173f/conformance/runner.ts). The runner checks Entity Card, deployment and workload reports even on rejections. A mismatch sets `ok: false` even if the decision matches. The summary omits the adapter’s raw report, so the independent rerun is essential.

## Scope

Run every selected ID in each category you claim. You may omit an entirely unimplemented category or mark its rows skipped. A partial category, an empty run, a mismatch or an inconsistent total prevents a claim. The starter derives `full` only when every ID in the chosen tier ran and matched. Otherwise a passing run earns `subset` with the sorted list of covered categories. The claim records the tier’s entire inventory in `suite.vectorCount` and the executed matches in `report.passed`.

## Complete example for one category

This Core report covers all three `did-key-resolution` cases. The remaining categories are omitted, so the claim has subset scope.

```json
{
  "adapter": "Example resolver",
  "tier": "core",
  "total": 3,
  "passed": 3,
  "skipped": 0,
  "failed": 0,
  "allMatched": true,
  "results": [
    {
      "id": "did-key/valid-ed25519",
      "category": "did-key-resolution",
      "description": "A well-formed Ed25519 did:key",
      "expected": "pass",
      "actual": "pass",
      "ok": true
    },
    {
      "id": "did-key/malformed-multibase",
      "category": "did-key-resolution",
      "description": "A did:key with corrupted base58 multibase payload",
      "expected": "fail",
      "actual": "fail",
      "ok": true
    },
    {
      "id": "did-key/wrong-method",
      "category": "did-key-resolution",
      "description": "A non-did:key DID passed to the did:key resolver",
      "expected": "fail",
      "actual": "fail",
      "ok": true
    }
  ]
}
```
