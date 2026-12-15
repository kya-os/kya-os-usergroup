// The explorer and registry starter use the same DIF release.
import { readFileSync } from "node:fs";
import { MCP_REPO_URL } from "./constants.mjs";

export const catalog = JSON.parse(readFileSync(new URL("../assets/vectors.json", import.meta.url), "utf8"));
export const source = `${MCP_REPO_URL}/blob/${catalog.commit}`;
export const manifest = `${source}/conformance/SUITE-MANIFEST.json`;
export const vectorBase = `${source}/conformance/vectors/`;
export const tiers = [
  { flag: "core", title: "Core", count: catalog.coreVectorCount, detail: "Start here. Accept valid proofs and reject tampered ones." },
  { flag: "adversarial", title: "Adversarial", count: catalog.adversarialVectorCount, detail: "Test tricky inputs and older formats. Skips Core." },
  { flag: "all", title: "Full suite", count: catalog.vectorCount, detail: `Run all ${catalog.coreVectorCount} Core and ${catalog.adversarialVectorCount} Adversarial tests.` },
];

export function tierOptions() {
  return tiers.map(({ flag, title, count }) => `<option value="${flag}">${title} (${count})</option>`).join("");
}

export const commands = tiers.map(({ flag }) => ({
  id: `run-${flag}`,
  text: [
    `git clone --depth 1 --branch ${catalog.release} \\`,
    `  ${MCP_REPO_URL}.git`,
    "cd kya-os-mcp",
    "pnpm install --frozen-lockfile",
    `pnpm run conformance --tier ${flag}`,
  ].join("\n"),
}));
