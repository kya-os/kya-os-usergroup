document.querySelector('a[href="#quickstart"]').addEventListener("click", () => {
  document.querySelector('input[name="scope"][value="core"]').checked = true;
});

// Verify the signature bytes of two fixed Core fixtures. The protocol's
// additional time, identity and request checks belong to the full harness.
const demo = document.getElementById("signature");
const controls = demo.querySelector(".switch");
const samples = [...demo.querySelectorAll(".reading")];

function bytes(encoded) {
  return Uint8Array.from(atob(encoded.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}

async function verify(sample) {
  const { jws, key } = sample.dataset;
  const [header, payload, signature] = jws.split(".");
  const publicKey = await crypto.subtle.importKey("raw", bytes(key), "Ed25519", false, ["verify"]);
  const data = new TextEncoder().encode(header + "." + payload);
  return crypto.subtle.verify("Ed25519", publicKey, bytes(signature), data);
}

function show(index) {
  samples.forEach((sample, i) => {
    sample.hidden = i !== index;
    controls.children[i].setAttribute("aria-pressed", String(i === index));
  });
  demo.dataset.valid = String(samples[index].dataset.valid);
}

try {
  const results = await Promise.all(samples.map(verify));
  samples.forEach((sample, i) => {
    sample.dataset.valid = String(results[i]);
    sample.querySelector("strong").textContent = results[i] ? "Signature valid" : "Signature invalid";
    controls.children[i].addEventListener("click", () => show(i));
  });
  controls.hidden = false;
  show(0);
} catch {
  // Unsupported browser or insecure context. Keep a labeled prediction,
  // never substitute the expected outcome for a measured result.
  samples[0].querySelector("strong").textContent = "Ed25519 unavailable here";
}
