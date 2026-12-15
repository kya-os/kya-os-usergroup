import { readFileSync } from "node:fs";
import { AUTHORITY_SCENARIOS } from "./constants.mjs";
import { esc, externalIcon } from "./html.mjs";
import { catalog, vectorBase } from "./suite.mjs";

// Decorative trace. Only the measured decision sets its color.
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

const inputs = JSON.parse(readFileSync(new URL("../assets/authority.json", import.meta.url)));

export function authorityDemo() {
  const buttons = AUTHORITY_SCENARIOS.map(([label], i) =>
    `<button type="button" aria-pressed="${i === 0}">${label}</button>`);
  const readings = AUTHORITY_SCENARIOS.map(([label, id], i) => {
    const vector = catalog.vectors.find((v) => v.id === id && v.tier === "core");
    if (!vector || !inputs[id]) throw new Error(`Missing Core demo case: ${id}`);
    const prediction = vector.expected === "pass" ? "accept" : "reject";
    return `<div class="reading" data-input="${esc(JSON.stringify(inputs[id]))}"${i ? " hidden" : ""}>
      <div><strong>${label}</strong><span>Expected to ${prediction}</span>
        <a href="${vectorBase}${esc(vector.file)}#L${vector.line}" aria-label="View vector for ${label}"><span>View </span>vector ${externalIcon}</a></div>
      <small>Open the Core test to inspect the signed grant.</small>
    </div>`;
  });
  return `<div class="demo" id="signature">
    <div class="demo-top">
      <span>Core example</span>
      <div class="switch" role="group" aria-label="Delegated access scenarios" hidden>${buttons.join("")}</div>
    </div>
    <div class="plot">${trace()}</div>
    <div role="status" aria-atomic="true">${readings.join("")}</div>
  </div>`;
}
