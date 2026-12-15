// Shared by the browser and the fixture generator. Only for the pinned Core
// examples. Key resolution happens at generation, with no network or user input.
function bytes(encoded) {
  return Uint8Array.from(atob(encoded.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}

async function signedDocument({ key, message, signature }) {
  const issuer = await crypto.subtle.importKey("raw", bytes(key), "Ed25519", false, ["verify"]);
  const data = new TextEncoder().encode(message);
  if (!await crypto.subtle.verify("Ed25519", issuer, bytes(signature), data)) return null;
  return JSON.parse(message);
}

function check(condition) {
  if (!condition) throw new Error("Inconsistent authority example");
}

function delegation(document, serverDid) {
  const { id, delegation: grant } = document.credentialSubject;
  check(grant.issuerDid === document.issuer && grant.subjectDid === id);
  check(grant.constraints.audience === serverDid && grant.status === "active");
  check(grant.scopes.length > 0 && grant.scopes.every((s) => grant.constraints.scopes.includes(s)));
  return grant;
}

async function revoked(document, list) {
  const entry = document.credentialStatus;
  const status = list.credentialSubject;
  check(list.id === entry.statusListCredential && list.issuer === document.issuer);
  check(entry.statusPurpose === "revocation" && status.statusPurpose === entry.statusPurpose);
  check(status.encodedList.startsWith("u") && /^\d+$/.test(entry.statusListIndex));
  const index = Number(entry.statusListIndex);
  const stream = new Response(bytes(status.encodedList.slice(1))).body;
  const bits = new Uint8Array(await new Response(stream.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  check(Number.isSafeInteger(index) && index < bits.length * 8);
  // StatusList2021 numbers bits from the most significant bit of each byte.
  return (bits[Math.floor(index / 8)] & (128 >> (index % 8))) !== 0;
}

export async function verifyAuthority({ serverDid, grant, parent, list }) {
  const document = await signedDocument(grant);
  if (!document) return "signature";
  const child = delegation(document, serverDid);
  check(Boolean(parent) === Boolean(child.parentId));
  check(Boolean(list) === Boolean(document.credentialStatus));
  if (parent) {
    const root = await signedDocument(parent);
    if (!root) return "signature";
    const source = delegation(root, serverDid);
    check(!source.parentId && source.id === child.parentId && source.subjectDid === child.issuerDid);
    if (!child.scopes.every((scope) => source.scopes.includes(scope))) return "scope";
  }
  if (list) {
    const status = await signedDocument(list);
    if (!status) return "signature";
    if (await revoked(document, status)) return "revoked";
  }
  return "allowed";
}
