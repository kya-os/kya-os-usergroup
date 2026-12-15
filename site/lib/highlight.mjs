// Highlight the small TypeScript and shell subsets used by the hub at
// build time. The browser only needs the shared theme colors.
import { esc } from "./html.mjs";
import { snippetText } from "./snippets.mjs";

const KEYWORDS = new Set([
  "import",
  "from",
  "const",
  "await",
  "async",
  "new",
  "export",
  "return",
  "type",
]);

const TOKEN =
  /(\/\/.*$)|('(?:[^'\\]|\\.)*')|(`(?:[^`\\]|\\.)*`)|([A-Za-z_$][\w$]*)|(\s+|.)/gm;

/** Highlight one line of TypeScript into token spans (pre-escaped HTML). */
export function highlightTs(line) {
  let out = "";
  for (const m of line.matchAll(TOKEN)) {
    const [, comment, str, template, word, rest] = m;
    if (comment !== undefined) out += `<span class="tok-com">${esc(comment)}</span>`;
    else if (str !== undefined || template !== undefined)
      out += `<span class="tok-str">${esc(str ?? template)}</span>`;
    else if (word !== undefined) {
      // `type` is contextual: a keyword before an import name or alias, a
      // plain property key when a colon follows (`{ type: 'text' }`).
      const keyword = KEYWORDS.has(word) && !(word === "type" && line[m.index + word.length] === ":");
      out += keyword ? `<span class="tok-kw">${esc(word)}</span>` : esc(word);
    }
    else out += esc(rest);
  }
  return out;
}

// The audit command uses unquoted words, flags, a scoped package and
// filenames. Keep all whitespace and the shell continuation intact.
function highlightShell(line) {
  return line.replace(/\S+/g, (word) => {
    let token = "cmd";
    if (word.startsWith("-")) token = "kw";
    else if (word.startsWith("@")) token = "str";
    else if (word.endsWith(".json")) token = "file";
    else if (word === "\\") token = "com";
    return `<span class="tok-${token}">${esc(word)}</span>`;
  });
}

/**
 * A code block from a lib/snippets.mjs snippet: one source, two renders. The
 * visible block carries build-time token highlighting, diff gutters (added
 * lines), and is the no-JS fallback
 * (select it by hand); with `copy`, a hidden raw <pre> carrying the plain
 * code sits beside it and the copy button (shipped hidden -
 * /ui/copy-prompt.js reveals it; `copyLabel` is its text) reads from THAT,
 * so clipboard text is always the plain code. lib/checks.mjs asserts the
 * visible block, the raw <pre>, and the snippet constant agree.
 */
export function codeBlock(snippet, { copy = true, copyLabel = "[ copy ]" } = {}) {
  const highlight = snippet.language === "shell" ? highlightShell : highlightTs;
  const code = snippet.lines
    .map(([text, added]) => `<span class="${added ? "cl hl" : "cl"}">${highlight(text)}</span>`)
    .join("");
  const copyPair = copy
    ? `\n      <pre id="${snippet.id}" hidden aria-hidden="true">${esc(snippetText(snippet))}</pre>\n      <button type="button" class="copy-code" data-copy-target="${snippet.id}" hidden>${copyLabel}</button>`
    : "";
  // has-copy reserves a top band inside the block for the overlaid button,
  // so no code line can run underneath it at any viewport width.
  return `<div class="code-wrap${copy ? " has-copy" : ""}">
      <pre class="code-block" data-snippet="${snippet.id}"><code>${code}</code></pre>${copyPair}
    </div>`;
}
