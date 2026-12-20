import { FOOTBALL_WEIGHT_WITH_MARKET, formatProbability } from "./forecast.mjs";

const footballShare = FOOTBALL_WEIGHT_WITH_MARKET * 100;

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
    text: `Compared with all controls at 100%, Dallas moves from ${formatProbability(forecast.baselineProbability)} to ${formatProbability(forecast.probability)}, a ${delta > 0 ? "+" : ""}${delta.toFixed(1)} percentage-point change ${forecast.marketImplied === null ? "without market data" : "with the market held fixed"}.`,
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
