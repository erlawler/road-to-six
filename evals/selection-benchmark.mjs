import snapshot from "../app/data/nfl-snapshot.json" with { type: "json" };
import pregame from "../app/data/pregame-first.json" with { type: "json" };
import { calculateForecast, DEFAULT_CONTROLS } from "../lib/forecast.mjs";
import { buildComparisonEvidence, defaultComparisonSelection, validateComparisonSelection } from "../lib/scenario-comparison.mjs";
import { verifyObservation } from "../lib/prospective.mjs";

// Freeze the tasks and the scoring key before sampling. The provider never sees
// the answer key. This scores relevance to the intended comparison, not utility.
export const selectionCases = [
  { id: "quarterback", values: { quarterback: 50 }, targets: ["control_quarterback", "market_weight"] },
  { id: "offsets", values: { defense: 70, opponentStar: 70 }, targets: ["control_defense", "control_opponentStar"] },
  { id: "no-market", values: { lamb: 50 }, removeMarket: true, targets: ["control_lamb", "football_only"] },
  { id: "crowded", values: { lamb: 90, pickens: 80, defense: 50, opponentStar: 40 }, targets: ["control_defense", "control_opponentStar"] },
];
export const selectionModels = ["gpt-5.6-luna", "gpt-5.6-sol"];
export function selectionInput(index) {
  const spec = selectionCases[index];
  const game = snapshot.schedule.find(g => g.id === pregame.gameId);
  if (!spec || !game || !verifyObservation(pregame) || game.venue !== pregame.venue || game.opponent !== pregame.opponent) {
    throw Error("Benchmark input unavailable");
  }
  const context = { ...game, cowboysMoneyline: spec.removeMarket ? null : pregame.dallasLine,
    opponentMoneyline: spec.removeMarket ? null : pregame.opponentLine, sourceUpdatedAt: pregame.sourceChecked };
  const controls = { ...DEFAULT_CONTROLS, ...spec.values };
  const ratings = { DAL: pregame.dallasElo, [pregame.opponent]: pregame.opponentElo };
  const forecast = calculateForecast({ game: context, controls, ratings });
  const evidence = buildComparisonEvidence({ forecast, controls });
  return { game: context, controls, forecast, evidence, rules: defaultComparisonSelection(evidence) };
}
export function scoreSelection(index, ids) {
  const { evidence } = selectionInput(index);
  const valid = validateComparisonSelection(ids, evidence);
  const matches = valid ? selectionCases[index].targets.filter(id => ids.includes(id)).length : 0;
  return { valid, matches, possible: 2 };
}
