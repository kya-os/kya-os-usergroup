import { esc, externalIcon } from "./html.mjs";
import { catalog, vectorBase } from "./suite.mjs";

// Decorative oscilloscope trace. Only the actual Web Crypto result can set
// the verdict. The source and expected outcome are available without JS.
function trace() {
  const strokes = Array.from({ length: 39 }, (_, i) => {
    const t = i / 38;
    const a = Math.round(34 + t * 146);
    const b = Math.round(204 - t * 180);
    const c = Math.round(295 + t * 94);
    return `<path d="M0 108 C64 108 78 ${a} 140 106 S230 ${b - 84} 287 97 S${c} ${b + 88} 395 121 S490 108 560 108" />`;
  }).join("");
  return `<svg class="trace" viewBox="0 0 560 216" aria-hidden="true" fill="none" stroke="currentColor">
    <g stroke-width="1.1">${strokes}</g>
    <path d="M0 108H560M280 0V216" stroke-dasharray="2 6" opacity=".5"/>
    <path d="M12 16h8m-4 -4v8m524 -4h8m-4 -4v8M12 200h8m-4 -4v8m524 -4h8m-4 -4v8" />
  </svg>`;
}

export function signatureDemo() {
  const sample = ({ id, jws, publicKeyJwk }, i) => {
    const vector = catalog.vectors.find((v) => v.id === id);
    const sig = Buffer.from(jws.split(".")[2], "base64url").toString("hex");
    return `<div class="reading" data-jws="${esc(jws)}" data-key="${esc(publicKeyJwk.x)}"${i ? " hidden" : ""}>
      <div><strong>Expected to ${vector.expected === "pass" ? "verify" : "fail"}</strong>
        <code>0x<b>${sig.slice(0, 2)}</b>${sig.slice(2, 10)}…${sig.slice(-6)}</code></div>
      <a href="${vectorBase}${esc(vector.file)}#L${vector.line}">View vector ${externalIcon}</a>
    </div>`;
  };
  return `<div class="demo" id="signature">
    <div class="demo-top">
      <div class="switch" role="group" aria-label="Ed25519 signature sample" hidden>
        <button type="button" aria-pressed="true">Original</button>
        <button type="button" aria-pressed="false">Tampered</button>
      </div>
    </div>
    <div class="plot">${trace()}</div>
    <div role="status" aria-atomic="true">${catalog.samples.map(sample).join("")}</div>
  </div>`;
}
