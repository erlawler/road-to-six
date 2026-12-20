import { calculateForecast, DEFAULT_CONTROLS, FOOTBALL_WEIGHT_WITH_MARKET, formatProbability } from "./forecast.mjs";

const footballShare = FOOTBALL_WEIGHT_WITH_MARKET * 100;

// Precision is for presentation only. Offsetting controls can leave a real
// difference well below one tenth of a point. Preserve its direction.
export function formatPointChange(points) {
  const magnitude = Math.abs(points);
  if (magnitude < 1e-9) return "0.0";
  if (magnitude < 0.005) return points < 0 ? "decrease under 0.01" : "increase under 0.01";
  return (points>0?"+":"")+points.toFixed(magnitude < 0.1 ? 2 : 1);
}

export function comparisonProbability(value, delta) {
  // Use aligned precision for the two endpoints when a small offset
  // would otherwise appear as a tie or as a much larger movement.
  return Math.abs(delta) > 1e-11 && Math.abs(delta) < 0.001
    ? (value * 100).toFixed(2) + "%" : formatProbability(value);
}

export function forecastMix(marketImplied) {
  return marketImplied === null ? "Football only" : `${100 - footballShare}% market · ${footballShare}% football`;
}

const CONTROL_LABELS = Object.freeze({
  quarterback: "Dak Prescott",
  lamb: "CeeDee Lamb",
  pickens: "George Pickens",
  williams: "Javonte Williams",
  defense: "Dallas defensive core",
  opponentStar: "Opposing player",
});

export function changedAssumptions(controls, opponentStarName) {
  return Object.entries(CONTROL_LABELS)
    .filter(([key]) => controls[key] !== 100)
    .map(([key, label]) => ({
      id: "control_" + key,
      name: key === "opponentStar" ? opponentStarName?.trim() || label : label,
      participation: controls[key],
    }));
}

export function buildComparisonEvidence({ forecast, controls, opponentStarName }) {
  const delta = forecast.scenarioDelta * 100;
  const evidence = [{
    id: "baseline_change",
    text: `Compared with all controls at 100%, Dallas moves from ${comparisonProbability(forecast.baselineProbability,forecast.scenarioDelta)} to ${comparisonProbability(forecast.probability,forecast.scenarioDelta)}, a ${formatPointChange(delta)} percentage-point change ${forecast.marketImplied === null ? "without market data" : "with the market held fixed"}.`,
  }];
  for (const { id, name, participation } of changedAssumptions(controls, opponentStarName)) {
    evidence.push({
      id,
      text: `${name} participation is set to ${participation}% instead of the 100% baseline. This is your scenario assumption, not a reported player condition.`,
    });
  }
  evidence.push(forecast.marketImplied === null ? {
    id: "football_only",
    text: "No usable paired market probability is applied. The result uses the football component and scenario assumptions only.",
  } : {
    id: "market_weight",
    text: `Football has a ${footballShare}% weight. Before probability limits, a 5 percentage point shift in the football estimate moves the blend by ${5 * FOOTBALL_WEIGHT_WITH_MARKET} point.`,
  });
  evidence.push({
    id: "sensitivity_limits",
    text: "Participation effects are hand-set sensitivity assumptions. They are not fitted estimates of a player's causal effect, and the displayed band is illustrative.",
  });
  return evidence;
}

export function defaultComparisonSelection(evidence) {
  return evidence.slice(0, 3).map(({ id }) => id);
}

export function hasSelectionChoice(evidence) {
  return evidence.length > 3;
}

const atLimit = value => value <= 0.05 + 1e-12 || value >= 0.95 - 1e-12;

// Use the same isolated effects for "Why?" and the instant comparison. Break
// practical ties in control order, even when floating point noise differs.
export function rankedEffects(game, ratings, changed) {
  return changed.map(({ id, name, participation }) => {
    const key = id.slice("control_".length);
    const isolated = calculateForecast({ game, ratings, controls: { ...DEFAULT_CONTROLS, [key]: participation } });
    return { id, key, name, effect: isolated.scenarioDelta, limited: atLimit(isolated.footballOnly) };
  }).sort((a, b) => Math.round(Math.abs(b.effect) * 1e12) - Math.round(Math.abs(a.effect) * 1e12));
}

export function instantComparison(evidence, scenario) {
  const original = defaultComparisonSelection(evidence);
  if (!scenario) return { ids: original, basis: "order" };
  const { game, ratings, controls, forecast } = scenario;
  const changed = changedAssumptions(controls);
  if (changed.length <= 2) return { ids: original, basis: "order" };
  // Clipping can reverse a ranking. Check the full scenario, each change
  // alone and each reset in context. Leave the forecast itself untouched.
  const ranked = rankedEffects(game, ratings, changed);
  if (atLimit(forecast.footballOnly) || ranked.some(({ key, limited }) =>
    limited || atLimit(calculateForecast({ game, ratings, controls: { ...controls, [key]: 100 } }).footballOnly)
  )) return { ids: original, basis: "limit" };
  const ids = ["baseline_change", ranked[0].id, ranked[1].id];
  return validateComparisonSelection(ids, evidence) ? { ids, basis: "effect" } : { ids: original, basis: "order" };
}

export function validateComparisonSelection(ids, evidence) {
  return Array.isArray(ids)
    && ids.length >= 1
    && ids.length <= 3
    && ids.includes("baseline_change")
    && new Set(ids).size === ids.length
    && ids.every((id) => typeof id === "string" && evidence.some((item) => item.id === id));
}

export function selectComparisonEvidence(ids, evidence) {
  if (!validateComparisonSelection(ids, evidence)) {
    throw new Error("Comparison selection must cite one to three distinct available evidence IDs including baseline_change");
  }
  return ids.map((id) => evidence.find((item) => item.id === id));
}
