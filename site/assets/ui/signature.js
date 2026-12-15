import { verifyAuthority } from "./authority.js";

document.querySelector('a[href="#quickstart"]').addEventListener("click", () => {
  document.querySelector('input[name="scope"][value="core"]').checked = true;
});

const demo = document.getElementById("signature");
const controls = demo.querySelector(".switch");
const samples = [...demo.querySelectorAll(".reading")];
const explanations = {
  allowed: "The signer can read and write. They granted read access only.",
  scope: "The signer can read and write, but can’t grant admin access.",
  revoked: "The issuer’s signed status list marks this grant as revoked.",
  signature: "The signature doesn’t match the signed grant.",
};

async function measure(sample) {
  const note = sample.querySelector("small");
  try {
    const result = await verifyAuthority(JSON.parse(sample.dataset.input));
    sample.querySelector("strong").textContent = result === "allowed" ? "Allowed" : "Denied";
    sample.querySelector("span").textContent = result === "signature" ? "Signature invalid" : "Signature valid";
    note.textContent = explanations[result];
    return result;
  } catch {
    // Keep the prediction separate from measured results. Missing gzip
    // support, for instance, only affects the signed status list.
    note.textContent = "Check unavailable in this browser. The result above is a prediction.";
    return null;
  }
}

const results = await Promise.all(samples.map(measure));
function show(index) {
  samples.forEach((sample, i) => {
    sample.hidden = i !== index;
    controls.children[i].setAttribute("aria-pressed", String(i === index));
  });
  const result = results[index];
  if (result) demo.dataset.valid = String(result === "allowed");
  else delete demo.dataset.valid;
  demo.dataset.outcome = result ?? "unavailable";
}

samples.forEach((_, i) => controls.children[i].addEventListener("click", () => show(i)));
show(0);
controls.hidden = false;
