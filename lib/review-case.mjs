import { formatProbability } from "./forecast.mjs";
import { evaluateAIOutput } from "./ai-evaluation.mjs";

// Controlled examples for a reviewer, never written to the operational ledger.
const choices = [
  ["accepted", "Valid selection", "The response cites the baseline and two approved facts."],
  ["changed", "Altered probability", "The response substitutes 62.0% for the approved 55.0%."],
  ["unknown", "Invented evidence", "The response cites a fact outside the approved set."],
  ["omitted", "Missing limitation", "The response drops a required statement of uncertainty."],
  ["stale", "Wrong source date", "The response replaces the approved source timestamp."],
];
export const reviewCases = choices.map(([id, name]) => ({id, name}));

export function reviewCase(id) {
  const choice = choices.find(row => row[0] === id);
  if (!choice) throw new RangeError("Unknown review case");
  const expected = {
    probability: 0.55, modelVersion: "review-fixture-v1", sourceUpdatedAt: "2026-12-16T14:00:00Z",
    expectedDrivers: [{label: "Illustrative baseline", impact: 5, evidence: "Synthetic five-point lift from 50%."}],
    expectedUncertainty: ["This is a synthetic scenario.", "The scenario is not a player report."],
    expectedComparisonEvidence: [{id:"baseline_change"}, {id:"control_lamb"}, {id:"sensitivity_limits"}],
  };
  const explanation = {
    probability: id === "changed" ? 0.62 : expected.probability,
    modelVersion: expected.modelVersion,
    sourceUpdatedAt: id === "stale" ? "2026-10-01T00:00:00Z" : expected.sourceUpdatedAt,
    drivers: expected.expectedDrivers,
    uncertainty: id === "omitted" ? expected.expectedUncertainty.slice(0,1) : expected.expectedUncertainty,
    comparisonEvidenceIds: ["baseline_change", id === "unknown" ? "unlisted_source" : "control_lamb", "sensitivity_limits"],
    summary: "Synthetic example for a contract check.", disclaimer: "Educational use only.",
  };
  const check = evaluateAIOutput({output: {explanation}, contract: expected});
  const failures = check.checks.filter(step => !step.passed).map(step => step.label);
  return {
    input: choice[2], failures, accepted: check.passed, count: check.passedChecks, total: check.totalChecks,
    decision: check.passed ? "Accept the evidence selection" : "Reject the selection and use the default facts",
    authority: formatProbability(expected.probability),
    submitted: formatProbability(explanation.probability),
  };
}
