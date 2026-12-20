import type { ComparisonEvidence } from "./scenario-comparison.mjs";
export function contextPlan(evidence: ComparisonEvidence[], aiIds?: unknown): {
  baseline: string[];
  shown: string[];
  canRank: boolean;
  result: "local" | "invalid" | "same" | "reordered" | "different";
  added: string[];
  removed: string[];
  message: string;
};
