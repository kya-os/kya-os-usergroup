// All registry values come from the same schema and vocabulary as CI.
// The static template and local submission guide remain usable without JS.
import { ADD_PROJECT_URL, ENTRY_TEMPLATE, REPO_URL, TEMPLATE_SLUG } from "./constants.mjs";
import { esc, externalIcon, promptBlock, selectField } from "./html.mjs";
import { ENTRY_PREVIEW, snippetText } from "./snippets.mjs";
import { DESCRIPTION_MAX, NAME_MAX } from "../../scripts/lib/builder-entry.mjs";
import { BUILDS_ON, KINDS } from "../../scripts/lib/registry-enums.mjs";

const github = `<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .3a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.23c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.66-.3-5.46-1.33-5.46-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.29-1.23 3.29-1.23.66 1.66.25 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.62-5.47 5.92.43.37.81 1.1.81 2.22v3.3c0 .32.22.7.83.58A12 12 0 0 0 12 .3Z"/></svg>`;
const branch = `<svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" fill="none" stroke-width="1.6" aria-hidden="true"><path d="M5 6v8m10-8c0 6-10 2-10 8"/><circle cx="5" cy="4" r="2"/><circle cx="15" cy="4" r="2"/><circle cx="5" cy="16" r="2"/></svg>`;

const dependencies = {
  "kya-os-mcp": "Uses the @kya-os/mcp SDK or reference implementation.",
  "kya-os-schema": "Uses the published KYA-OS schemas.",
  "kya-os": "Builds on the written specification, such as a translation.",
  spec: "Implements the protocol directly, such as an independent verifier.",
};

function field(name, label, control, hint = "") {
  return `<div class="eb-field">
    <label class="eb-label" for="entry-${name}">${label}</label>
    ${control}
    ${hint ? `<span class="eb-hint" id="hint-${name}">${hint}</span>` : ""}
    <span class="eb-err" id="error-${name}" data-err="${name}"></span>
  </div>`;
}

function input(name, placeholder, attrs = "") {
  const url = name === "homepage" || name === "repo";
  return `<input id="entry-${name}" name="${name}" type="${url ? "url" : "text"}" placeholder="${esc(placeholder)}" spellcheck="false" ${attrs}/>`;
}

function extras(rails) {
  const choice = (name, value, description) => `<label><input type="checkbox" name="${name}" value="${esc(value)}"/><span>${description}</span></label>`;
  return `<details class="eb-extras">
    <summary>Optional details <span>Repository, dependencies and contact</span></summary>
    ${field("repo", `${branch} Public Git repository`, input("repo", "https://github.com/org/project"), "Leave this blank for private code. Any public Git host works.")}
    ${field("github", "GitHub username", input("github", "your-username", 'maxlength="39"'))}
    <fieldset class="eb-options">
      <legend>What does your project build on?</legend>
      <p>Select any that apply. Leave all unchecked to omit <code>buildsOn</code>.</p>
      ${BUILDS_ON.map((key) => choice("buildsOn", key, `<code>${key}</code> ${esc(dependencies[key])}`)).join("")}
    </fieldset>
    <details class="eb-standards">
      <summary>Standards used <span id="entry-standards-count"></span></summary>
      <div class="eb-options">${[...rails].sort((a,b) => a.slug.localeCompare(b.slug, "en"))
        .map(({ slug, standard }) => choice("standards", slug, esc(standard))).join("")}</div>
    </details>
  </details>`;
}

function preview() {
  return `<div class="eb-side">
    <div class="eb-card">
      <div class="eb-caption">Directory preview</div>
      <div class="eb-identity"><span id="entry-monogram" aria-hidden="true">K</span>
        <div><h3 id="entry-title">Your project</h3><span id="entry-type">Project type</span></div></div>
      <p id="entry-summary">Your description will appear here.</p>
      <span id="entry-domain" hidden></span>
      <details class="eb-address">
        <summary><span>builders.kya-os.org/builders/#<b id="entry-anchor">your-project</b></span> <span>Edit</span></summary>
        ${field("slug", "Directory slug", input("slug", ENTRY_TEMPLATE.slug, 'maxlength="40"'), "Use 2 to 40 lowercase letters, digits or dashes. Clear to use the project name.")}
      </details>
    </div>
    <p id="entry-status" role="status"></p>
    <div class="eb-actions">
      <a id="entry-issue" target="_blank" rel="noopener noreferrer" aria-disabled="true">${github} Request listing on GitHub ${externalIcon}</a>
      <button type="button" id="entry-download" disabled>Download JSON</button>
    </div>
    <p class="eb-note">Review your public issue draft in <a href="${REPO_URL}">kya-os/kya-os-usergroup</a> before posting. A reviewed pull request publishes your listing.</p>
    <details class="eb-source">
      <summary>Review JSON or submit a pull request</summary>
      <div class="eb-file">registry/builders/<span id="entry-filename">your-project.json</span></div>
      <pre id="entry-preview" class="eb-json">${esc(snippetText(ENTRY_PREVIEW))}</pre>
      <div class="eb-actions">
        <button type="button" data-copy-target="entry-preview" hidden disabled>Copy JSON</button>
        <a id="entry-pr" target="_blank" rel="noopener noreferrer" aria-disabled="true">Open GitHub editor ${externalIcon}</a>
      </div>
      <p class="eb-note">Save the JSON in your fork. Run <code>npm test</code> and commit the generated badge allowlist with your entry using <code>git commit -s</code>. <a href="${REPO_URL}/blob/main/CONTRIBUTING.md">PR guide ${externalIcon}</a></p>
    </details>
  </div>`;
}

export function sectionEntryBuilder(interopSorted) {
  const options = '<option value="">Choose a type</option>' + KINDS.map((kind) =>
    `<option value="${kind}">${kind[0].toUpperCase() + kind.slice(1)}</option>`).join("");
  return `  <section id="build-entry">
    <h2>Add your project</h2>
    <p class="eb-lede">Help developers find your work. Get a shareable directory link and a README badge when your listing merges. You can <a href="/conformance/#how-verification-works">add verification later</a>.</p>
    <form id="entry-builder" class="eb" data-template="${TEMPLATE_SLUG}" hidden novalidate>
      <div class="eb-grid">
        <div class="eb-fields">
          <div class="eb-pair">
            ${field("name", "Project name", input("name", "Your project", `required maxlength="${NAME_MAX}"`))}
            ${field("kind", "Project type", selectField("entry-kind", "Project type", options, "kind"))}
          </div>
          ${field("homepage", "Public project URL", input("homepage", "https://example.com", "required"), "Private repository? Link your website or public docs. Keep private links and tokens out of this form.")}
          ${field("description", `Short description <span id="entry-desc-count">0/${DESCRIPTION_MAX}</span>`,
            `<textarea id="entry-description" name="description" required maxlength="${DESCRIPTION_MAX}" rows="3" placeholder="What does your project do with KYA-OS?"></textarea>`)}
          ${extras(interopSorted)}
        </div>
        ${preview()}
      </div>
    </form>
    <details class="disclosure">
      <summary>Use the template manually</summary>
      <pre data-snippet="entry-preview">${esc(snippetText(ENTRY_PREVIEW))}</pre>
      <p class="note"><a href="${esc(ADD_PROJECT_URL)}">Edit the template on GitHub ${externalIcon}</a> or copy it to a local fork. Set the date and save the file as <code>registry/builders/&lt;your-slug&gt;.json</code>. Follow the <a href="${REPO_URL}/blob/main/CONTRIBUTING.md">contribution guide</a> to open a pull request, or share the file with a teammate.</p>
      ${promptBlock("prompt-join-registry")}
    </details>
  </section>`;
}
