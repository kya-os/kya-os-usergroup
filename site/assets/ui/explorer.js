// Enhance the always-available source links. Keep filters in the URL so
// an implementer can share a failing ID without sending a report anywhere.
const byId = (id) => document.getElementById(id);
const root = byId("vectors");
const tier = byId("tier");
const claimTier = byId("claim-tier");
const category = byId("category");
const query = byId("query");
const more = byId("show-more");
const scopes = [...document.querySelectorAll('input[name="scope"]')];
const size = 6;

function result({ id, description, expected, file, line, tier }) {
  const row = document.createElement("li");
  const link = document.createElement("a");
  link.href = root.dataset.source + encodeURIComponent(file) + "#L" + line;
  const text = document.createElement("span");
  const name = document.createElement("code");
  name.textContent = id;
  text.append(name, description);
  const decision = document.createElement("span");
  decision.className = "decision";
  decision.textContent = expected === "pass" ? "Accept" : "Reject";
  const group = document.createElement("small");
  group.textContent = tier === "core" ? "Core" : "Adversarial";
  decision.append(group);
  link.append(text, decision);
  row.append(link);
  return row;
}

function enhance(vectors) {
  // Lead with the pair from the overview, then preserve file order.
  const examples = ["signed-proof/valid-basic", "signed-proof/tampered-signature"];
  vectors.sort((a, b) => Number(examples.includes(b.id)) - Number(examples.includes(a.id)));
  const params = new URLSearchParams(location.search);
  const select = (input, value) => {
    if ([...input.options].some((o) => o.value === value)) input.value = value;
  };
  function updateCategories() {
    const previous = category.value;
    const names = new Set(vectors.filter((v) => tier.value === "all" || v.tier === tier.value).map((v) => v.category));
    category.options.length = 1;
    for (const name of [...names].sort()) category.add(new Option(name, name));
    select(category, previous);
  }
  select(tier, params.get("tier") ?? scopes.find((input) => input.checked)?.value);
  updateCategories();
  select(category, params.get("category"));
  query.value = params.get("q") || "";

  let matches = [];
  let count = 0;
  function append() {
    const next = matches.slice(count, count + (count ? 30 : size));
    byId("results").append(...next.map(result));
    count += next.length;
    more.textContent = `Show ${Math.min(30, matches.length - count)} more`;
    more.hidden = count === matches.length;
    byId("matches").textContent = count
      ? `Showing ${count} of ${matches.length} vector${matches.length === 1 ? "" : "s"}`
      : "No matches. Change scope or reset the filters.";
  }

  function render(updateUrl = true) {
    const words = query.value.toLowerCase().trim().split(/\s+/);
    claimTier.value = tier.value;
    scopes.find((input) => input.value === tier.value).checked = true;
    matches = vectors.filter((v) => {
      if (tier.value !== "all" && tier.value !== v.tier) return false;
      if (category.value && category.value !== v.category) return false;
      const haystack = [v.id, v.category, v.description].join(" ").toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
    byId("results").replaceChildren();
    count = 0;
    append();
    if (updateUrl) {
      const url = new URL(location.href);
      for (const [key, value] of [["tier", tier.value], ["category", category.value], ["q", query.value]]) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      if (root.contains(document.activeElement)) url.hash = "vectors";
      else if (document.activeElement === claimTier) url.hash = "how-verification-works";
      else if (scopes.includes(document.activeElement)) url.hash = "quickstart";
      history.replaceState(null, "", url);
    }
  }
  tier.addEventListener("input", updateCategories);
  for (const input of [tier, category, query]) input.addEventListener("input", () => render());
  for (const input of [...scopes, claimTier]) input.addEventListener("change", () => {
    tier.value = input.value;
    updateCategories();
    render();
  });
  byId("reset").addEventListener("click", () => {
    tier.value = "core";
    updateCategories();
    category.value = "";
    query.value = "";
    render();
    query.focus();
  });
  more.addEventListener("click", () => {
    const firstAdded = count;
    append();
    byId("results").children[firstAdded].firstElementChild.focus({ preventScroll: true });
  });
  render(false);
  byId("fallback").hidden = true;
  byId("catalog").hidden = false;
  // Keep deep links below this expanding list aligned on first load.
  const target = document.getElementById(location.hash.slice(1));
  if (target && (root.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING)) {
    target.scrollIntoView({ behavior: "instant" });
  }
}

try {
  const response = await fetch("/conformance/vectors.json");
  if (!response.ok) throw new Error("Vector index unavailable");
  const index = await response.json();
  if (index.commit !== root.dataset.release) throw new Error("Vector index is from a different release");
  enhance(index.vectors);
} catch {
  byId("fallback").prepend("Search unavailable. ");
}
