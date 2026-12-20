import { hasSelectionChoice, instantComparison, validateComparisonSelection } from "./scenario-comparison.mjs";

// A presentation policy. The server remains the authority for validation and spend.
export function contextPlan(evidence, aiIds = null, scenario) {
  const { ids: baseline, basis } = instantComparison(evidence, scenario);
  const canRank = hasSelectionChoice(evidence);
  const valid = validateComparisonSelection(aiIds, evidence);
  const shown = valid ? aiIds : baseline;
  const added = shown.filter(id => !baseline.includes(id));
  const removed = baseline.filter(id => !shown.includes(id));
  const match = shown.every((id, i) => baseline[i] === id);
  const result = !valid ? (aiIds === null ? "local" : "invalid")
    : added.length || removed.length ? "different"
      : match ? "same" : "reordered";
  const names = {
    local: canRank ? "Default evidence. AI can prioritize up to three facts for this scenario."
      : "All available facts are shown. Change a participation assumption to give AI a choice.",
    invalid: "Unverified selection. Showing the default facts instead.",
    same: "AI selected the same facts in the same order as the default.",
    reordered: "AI changed the order, but selected the same facts.",
    different: "AI selection vs. default: " + added.length + " added, " + removed.length + " omitted."
  };
  return { baseline, shown, basis, canRank, result, added, removed, message: names[result] };
}
