import type { ComparisonEvidence, ComparisonScenario } from "./scenario-comparison.mjs";
export function contextPlan(evidence: ComparisonEvidence[], aiIds?: unknown, scenario?: ComparisonScenario): {
  basis: "order" | "limit" | "effect";
  baseline: string[];
  shown: string[];
  canRank: boolean;
  result: "local" | "invalid" | "same" | "reordered" | "different";
  added: string[];
  removed: string[];
  message: string;
};
