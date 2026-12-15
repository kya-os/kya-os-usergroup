import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { verifyAuthority } from "../../site/lib/authority.mjs";
import { authorityDemo } from "../../site/lib/home-sections.mjs";
import { catalog, vectorBase } from "../../site/lib/suite.mjs";
import { esc } from "../../site/lib/html.mjs";

const bytes = readFileSync(new URL("../../site/assets/authority.json", import.meta.url));
const examples = JSON.parse(bytes);
const cases = {
  "delegation-chain/valid-two-hop-attenuated": "allowed",
  "delegation-chain/scope-widening": "scope",
  "status-list/revoked-credential": "revoked",
  "delegation-chain/tampered-signature": "signature",
};

test("each demo decision comes from the signed Core input, not the expected label", async () => {
  assert.equal(createHash("sha256").update(bytes).digest("hex"), "504a1f96139a5a92190e0607d434392f723b33a73d06b28f08379734a3454769");
  const html = authorityDemo();
  assert.doesNotMatch(html, /data-valid=|Signature (in)?valid|>Allowed<|>Denied</);
  assert.deepEqual(Object.keys(examples), Object.keys(cases));
  for (const [id, reason] of Object.entries(cases)) {
    const vector = catalog.vectors.find((v) => v.id === id);
    assert.equal(vector.tier, "core");
    assert.equal(vector.expected, reason === "allowed" ? "pass" : "fail");
    assert.equal(await verifyAuthority(examples[id]), reason);
    assert.ok(html.includes(`href="${vectorBase}${vector.file}#L${vector.line}"`));
    assert.ok(html.includes(`data-input="${esc(JSON.stringify(examples[id]))}"`));
  }
});

test("a bad signature on any supporting document takes precedence over permissions", async () => {
  for (const [id, input] of Object.entries(examples)) {
    for (const part of ["grant", "parent", "list"]) {
      if (!input[part]) continue;
      const changed = structuredClone(input);
      changed[part].message += " ";
      assert.equal(await verifyAuthority(changed), "signature", `${id} ${part}`);
    }
  }
});

test("missing evidence and a different audience cannot authorize a grant", async () => {
  const read = examples["delegation-chain/valid-two-hop-attenuated"];
  const revoked = examples["status-list/revoked-credential"];
  await assert.rejects(verifyAuthority({ ...read, parent: undefined }));
  await assert.rejects(verifyAuthority({ ...read, serverDid: "did:web:other.example" }));
  await assert.rejects(verifyAuthority({ ...revoked, list: undefined }));
});

test("the signed status bit determines revocation even when the grant says active", async () => {
  const input = structuredClone(examples["status-list/revoked-credential"]);
  const grant = JSON.parse(input.grant.message);
  assert.equal(grant.credentialSubject.delegation.status, "active");
  assert.equal(grant.credentialStatus.statusListIndex, "42");
  const list = JSON.parse(input.list.message);
  const bits = gunzipSync(Buffer.from(list.credentialSubject.encodedList.slice(1), "base64url"));
  assert.equal(bits[5] & 0x20, 0x20);
  // Clear only bit 42, leaving other revocations intact, and re-sign the
  // two fixture documents with the same disposable test key.
  bits[5] &= ~0x20;
  list.credentialSubject.encodedList = "u" + gzipSync(bits).toString("base64url");
  input.list.message = JSON.stringify(list);
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  for (const envelope of [input.grant, input.list]) {
    envelope.key = publicKey.export({ format: "jwk" }).x;
    envelope.signature = sign(null, Buffer.from(envelope.message), privateKey).toString("base64url");
  }
  assert.equal(await verifyAuthority(input), "allowed");
});
