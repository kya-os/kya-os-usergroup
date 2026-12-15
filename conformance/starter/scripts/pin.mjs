// Pinned to committed DIF blobs. Update the metadata, hashes and harness
// digests together. The tag is descriptive. Downloads always use the SHA.
export const PIN = Object.freeze({
  repo: 'decentralized-identity/kya-os-mcp',
  ref: 'v1.29.0',
  commit: '2aa9ea5974afd85b515e6593490ccaab7d56173f',
  package: '@kya-os/mcp',
  packageVersion: '1.29.0',
  suiteVersion: '1.18.0',
  vectorCount: 667,
  coreVectorCount: 86,
  adversarialVectorCount: 581,
  vectorSetHash: 'sha256:2203c5d0cf559bde05084d8eefbcd7cc82ff0f8df09435318e2161084b7c2463',
  coreVectorSetHash: 'sha256:a3e8668c53c4f1e2b14f5f08f5daa843b2a56e75ee8a6b23be6a9f8698dd9bf5',
});

// SHA-256 of JSON.stringify([commit, ...sorted Python filenames]). Checked
// against the upstream Git tree by scripts/index-vectors.mjs on pin updates.
export const PYTHON_INVENTORY_HASH = '5ffdb230dee51960cdc26a87651fb83dfcfe126821c47d428b8189bd7f440ec4';

// Harness and cross-verifier data are pinned separately. Never fold these
// files into the normative vector set. Python also reads reference overlays.
export const HARNESS = Object.freeze({
  'SUITE-MANIFEST.json': 'd32ca790c83ac67afcdcc0c5cd0a403df99aaf5b00332b9a83262acfb584fb96',
  'core-tier.json': 'c32bf8f0c6f7435d3e4c35b5b29722c31b246f0f3b2fd9c56ba73b6bdc15a06b',
  'types.ts': '91142ff13905f6c7bacf20c7c9831c29621e303f5498f37e70ee414d65d0f004',
  'loader.ts': '92b2c5a726c07785094d2fc029ee8fdf5b53054ad75a8985c8576f267c0cc952',
  'runner.ts': 'da77da2fbac1e5791737c8ce31cb2fbe903406937b4c4757b79fe128511bcf30',
  'unseen-code-points.json': '9821a7f7c4dc8fffe957ee3bec861a68a31b4b4998750e6230371f4b9c041699',
  'attestation_codes.py': '091e43ec8c57c4e302c2e8701f5c11677ccc01f32dd2120302c78b1f53455f59',
  'attestation_proofs.py': 'c781883f9812747af5e47889c25cbbc7613343081eb8a4cccb0b9ab435ad6f29',
  'audit_merkle.py': 'd0295a8ebe90a5399a387b63535c9a7a8aab0987c1d8022465b84a6608db00a5',
  'base64url.py': 'cb3e2fa1bdcc5d11f8edb4681817809af2181cc0e4f092c3d2406f93d77a94b9',
  'card_proof.py': '76a4fc77c278583cd67d733f20a8b2c8258c7ace26189403095bfe23f1717149',
  'chain_binding.py': '3245f9ac5c2647c583ed8f0db4a8d1e93446e3c6a137a158343862bae36d29af',
  'delegation_cases.py': '15e2f7d15ff4f3b8938f6272d415cee6c4bc7077991299311822d80d93626392',
  'delegation_ref.py': '4f39564e59eae16cb7cee46860568ee67c0c27bb24fb6c9d423ece4943cbf409',
  'digests.py': '95d44715e566791a2f6c793224d87a6c6ec839e94bfe66091b55ea37829b34c5',
  'ed25519.py': '87ce59af2004a123f5cd0e80183875d3990b0f424f8a9ff604dcbf38146fe834',
  'proof_cases.py': '850509762f5bb1f7bc1a08311fca6964ebd9cfb738acd738aa5f70204387f018',
  'proof_key.py': 'dbc3082f61a93885b4626ee0b0e93d0e80120dd97c08382f1f84d749adc635d8',
  'reference/agent-deployment.json': '3000d54bdad177e36af333507d8ea80a0808ad2ad85043c41016685ec57f9890',
  'reference/entity-card-attestation.json': 'd0a2ebce04c2b701b8a90a6047427f4a831772367de41a07179fe8661e36e749',
  'reference/workload-identity.json': 'd3f14ee3bdb51c4d5165be26dbb15f8eefc47f326665ca8c4280a18e30d9bf78',
  'request_binding.py': 'cd8b10166b93a50cb7e124ce7cbd8fe3414f1f499e3d2cab80e05f3c8e9a1e00',
  'request_proof.py': 'daa5031460435c2176b9b07091ba3f5d932d9f0f2ae1639a58499f898c58fb3b',
  'response_proof.py': 'aa766088e5ad52c92705f3f00e9f24eaf8acc4434d335a7190d2eafde71e5aa6',
  'signed_form.py': '9d6941a96c6a4a29ad13d6fda9f0f9ffd7920503d90563601a2e98b2029fa015',
  'status_list.py': 'f3913747408219daef2454cff0479799be87b1379af376b0a9771a7931209389',
  'strict_json.py': '4f75f905dad7b1c7fea8aa1d70ffdd6c42f031fa195703ea3896fdbb639a5057',
  'verify.py': '6ffb88bba087801f0fbe7835d6e257da799557c5439422e194acb92e9deeead5',
  'webvh_log.py': '8f0335273087120d39e87683a17d587f56b549669daedd7f6353621853f19d8e',
  'workload_codes.py': 'e624e387c499ab6c700cbc21bec446dcb5942d3eebcc0fe7e21d56fdf4856151',
});
