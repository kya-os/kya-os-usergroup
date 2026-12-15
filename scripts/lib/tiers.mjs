// Issuance and registry validation share the exact starter policy.
// The badge worker checks the same release independently.
import { tierSuite } from "../../conformance/starter/scripts/coverage.mjs";
import { PIN } from "../../conformance/starter/scripts/pin.mjs";
import { TIER_CATEGORIES, TIER_VERSION } from "./registry-enums.mjs";
export { tierLabel } from "./builder-entry.mjs";

export function suiteForTier(tier) {
  if (PIN.suiteVersion !== TIER_VERSION) throw new Error("Registry and starter suite versions disagree");
  return tierSuite(PIN, tier);
}

export function categoriesForTier(tier) {
  if (!Object.hasOwn(TIER_CATEGORIES, tier)) throw new Error(`Unknown tier: ${tier}`);
  return TIER_CATEGORIES[tier];
}
