// Prepare a listing locally. Nothing is submitted from this page.
import { builderEntryErrors, DESCRIPTION_MAX, isHttpsUrl, listingIssueUrl, newEntryUrl, projectSlug } from "./builder-entry.js";
import * as vocab from "./registry-enums.js";

const form = document.getElementById("entry-builder");
if (form) init(form);

function init(form) {
  const byId = (id) => form.querySelector("#entry-" + id);
  const control = (name) => form.elements.namedItem(name);
  const text = (name) => control(name).value.trim();
  const checked = (name) => [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((el) => el.value);
  const interopSlugs = new Set(vocab.INTEROP_RAILS.map(({ slug }) => slug));
  // The page already carries every visible builder as an anchor. CI still
  // checks both registries again in case another listing merged since then.
  const reserved = new Set([...interopSlugs, form.dataset.template, ...[...document.querySelectorAll("[id]")].map((el) => el.id)]);
  const preview = byId("preview");
  const download = byId("download");
  const copy = form.querySelector("[data-copy-target]");
  const fields = [...form.querySelectorAll("[data-err]")].map((el) => el.dataset.err);
  const touched = new Set();
  let slugEdited = false;
  control("kind").required = true;
  for (const name of fields) {
    const hint = form.querySelector("#hint-" + name);
    control(name).setAttribute("aria-describedby", (hint ? hint.id + " " : "") + "error-" + name);
  }

  function readEntry() {
    const d = new Date();
    const date = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const entry = {
      name: text("name"), slug: text("slug") || projectSlug(text("name")),
      description: text("description"), homepage: text("homepage"), kind: text("kind"), listedAt: date,
    };
    if (text("repo")) entry.repo = text("repo");
    if (text("github")) entry.contact = { github: text("github") };
    for (const key of ["buildsOn", "standards"]) {
      const values = checked(key);
      if (values.length) entry[key] = values;
    }
    return Object.fromEntries(vocab.BUILDER_KEYS.filter((key) => entry[key] !== undefined).map((key) => [key, entry[key]]));
  }

  function render() {
    const entry = readEntry();
    const problems = new Map();
    for (const { field, message } of builderEntryErrors(entry, { filename: entry.slug + ".json", vocab, interopSlugs })) {
      problems.set(field === "contact" ? "github" : field, message);
    }
    if (!entry.name) problems.set("name", "Enter your project name.");
    if (!entry.kind) problems.set("kind", "Choose the type that best describes your project.");
    if (!entry.homepage) problems.set("homepage", "Add a public link to your project or docs.");
    if (!entry.description) problems.set("description", "Describe what your project does with KYA-OS.");
    if (problems.has("github")) problems.set("github", "Use a GitHub username without the @ sign.");
    if (reserved.has(entry.slug)) problems.set("slug", "This directory address is taken. Choose a different slug.");
    else if (problems.has("slug")) problems.set("slug", "Enter a slug with 2 to 40 lowercase letters, digits or dashes.");
    for (const key of ["homepage", "repo"]) {
      if (!entry[key]) continue;
      if (!isHttpsUrl(entry[key]) || !/^https:\/\/\S+$/i.test(entry[key])) {
        problems.set(key, "Use a complete public URL beginning with https://");
      } else {
        const url = new URL(entry[key]);
        if (url.username || url.password) problems.set(key, "Remove login details from this public link.");
      }
    }
    for (const name of fields) {
      const show = problems.has(name) && (name === "slug" ? slugEdited || (entry.name && touched.has("name")) : touched.has(name));
      const message = show ? problems.get(name) : "";
      form.querySelector("#error-" + name).textContent = message;
      control(name).setAttribute("aria-invalid", String(Boolean(message)));
      if (message && name === "slug") form.querySelector(".eb-address").open = true;
    }

    byId("title").textContent = entry.name || "Your project";
    byId("monogram").textContent = [...entry.name][0]?.toUpperCase() || "K";
    byId("type").textContent = entry.kind || "Project type";
    byId("summary").textContent = entry.description || "Your description will appear here.";
    byId("domain").hidden = problems.has("homepage");
    byId("domain").textContent = problems.has("homepage") ? "" : new URL(entry.homepage).host;
    byId("anchor").textContent = entry.slug || "your-project";
    byId("filename").textContent = (entry.slug || "your-project") + ".json";
    byId("desc-count").textContent = `${control("description").value.length}/${DESCRIPTION_MAX}`;
    byId("standards-count").textContent = entry.standards ? `(${entry.standards.length} selected)` : "";
    preview.textContent = JSON.stringify(entry, null, 2);
    const valid = problems.size === 0;
    const issue = byId("issue");
    const editor = byId("pr");
    for (const link of [issue, editor]) {
      link.removeAttribute("href");
      link.setAttribute("aria-disabled", "true");
    }
    download.disabled = copy.disabled = !valid;
    const status = byId("status");
    if (valid) {
      issue.href = listingIssueUrl(vocab.REPO_URL, entry);
      editor.href = newEntryUrl(vocab.REPO_URL, entry);
      for (const link of [issue, editor]) link.removeAttribute("aria-disabled");
      status.textContent = "Ready for review. Check that every detail is public.";
    } else {
      const first = [...problems.keys()].find((name) => touched.has(name) || !fields.includes(name) || (name === "slug" && touched.has("name")));
      status.textContent = first ? problems.get(first) : "Complete the four project fields to continue.";
    }
  }

  function update(event) {
    const { name, value } = event.target;
    if (!name) return;
    if (event.type === "change") touched.add(name);
    else if (name !== "slug") touched.delete(name);
    if (name === "slug") slugEdited = value.trim() !== "";
    if (name === "name" && !slugEdited) control("slug").value = projectSlug(value);
    render();
  }

  control("slug").addEventListener("blur", () => {
    if (!slugEdited) control("slug").value = projectSlug(text("name"));
  });
  download.addEventListener("click", () => {
    render();
    if (download.disabled) return;
    const file = new Blob([preview.textContent + "\n"], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = byId("filename").textContent;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  });
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  form.addEventListener("submit", (event) => event.preventDefault());
  form.hidden = false;
  render();
}
