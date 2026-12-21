// Fixed scenarios and order for the expanded fact ID comparison. The key
// stays outside both prompts. The original four fixtures remain unchanged.
import { calculateForecast, DEFAULT_CONTROLS } from "../lib/forecast.mjs";
import { buildComparisonEvidence, validateComparisonSelection } from "../lib/scenario-comparison.mjs";
import { selectionCases, selectionInput } from "./selection-benchmark.mjs";

export const lunaCases = [
  ...selectionCases,
  { id:"defense-only", values:{ defense:70 }, removeMarket:true, targets:["control_defense","football_only"] },
  { id:"back-only", values:{ williams:0 }, targets:["control_williams","market_weight"] },
  { id:"pickens-only", values:{ pickens:60 }, removeMarket:true, targets:["control_pickens","football_only"] },
  { id:"opponent-only", values:{ opponentStar:30 }, targets:["control_opponentStar","market_weight"] },
  { id:"quarterback-small", values:{ quarterback:80 }, removeMarket:true, targets:["control_quarterback","football_only"] },
  { id:"lamb-only", values:{ lamb:20 }, targets:["control_lamb","market_weight"] },
  { id:"offsets-unpriced", values:{ defense:70, opponentStar:70 }, removeMarket:true, targets:["control_defense","control_opponentStar"] },
  { id:"two-receivers", values:{ lamb:70, pickens:20 }, targets:["control_lamb","control_pickens"] },
  { id:"small-counter", values:{ quarterback:90, opponentStar:80 }, removeMarket:true, targets:["control_quarterback","control_opponentStar"] },
  { id:"back-and-line", values:{ williams:20, defense:40 }, targets:["control_williams","control_defense"] },
  { id:"pass-and-run", values:{ quarterback:70, williams:20 }, removeMarket:true, targets:["control_quarterback","control_williams"] },
  { id:"receivers-and-back", values:{ lamb:90, pickens:20, williams:50 }, removeMarket:true, targets:["control_pickens","control_williams"] },
  { id:"three-opposing", values:{ quarterback:80, defense:60, opponentStar:50 }, targets:["control_opponentStar","control_quarterback"] },
  { id:"four-unpriced", values:{ quarterback:90, pickens:30, defense:40, opponentStar:80 }, removeMarket:true, targets:["control_defense","control_pickens"] },
  { id:"five-changes", values:{ quarterback:90, lamb:40, pickens:90, williams:70, opponentStar:70 }, targets:["control_lamb","control_opponentStar"] },
  { id:"all-six", values:{ quarterback:80, lamb:70, pickens:60, williams:80, defense:10, opponentStar:20 }, removeMarket:true, targets:["control_opponentStar","control_defense"] },
];

export function lunaInput(index) {
  if (!Number.isInteger(index) || !lunaCases[index]) throw RangeError("Invalid scenario");
  if (index < selectionCases.length) return selectionInput(index);
  const spec = lunaCases[index];
  const { game, ratings } = selectionInput(spec.removeMarket ? 2 : 0);
  const controls = { ...DEFAULT_CONTROLS, ...spec.values };
  const forecast = calculateForecast({ game, ratings, controls });
  return { game, ratings, controls, forecast, evidence:buildComparisonEvidence({ forecast, controls }) };
}

export function scoreLuna(index, ids) {
  const valid = validateComparisonSelection(ids, lunaInput(index).evidence);
  return { valid, matches:valid ? lunaCases[index].targets.filter(id => ids.includes(id)).length : 0, possible:2 };
}

export const lunaArms = [
  { model:"gpt-5.6-luna", effort:"default" },
  { model:"gpt-6-luna", effort:"default" },
  { model:"gpt-5.6-luna", effort:"none" },
  { model:"gpt-6-luna", effort:"none" },
];

// A balanced Latin square puts each setting in each position exactly once
// per case and balances every ordered pair of consecutive settings.
const order = [[0,1,3,2], [1,2,0,3], [2,3,1,0], [3,0,2,1]];
export const trialCount = lunaCases.length * lunaArms.length * order.length;
export function lunaTrial(ordinal) {
  if (!Number.isInteger(ordinal) || ordinal < 0 || ordinal >= trialCount) throw RangeError("Invalid trial");
  const block = Math.floor(ordinal / 4);
  const round = Math.floor(block / lunaCases.length);
  const index = (block * 7 + round * 3) % lunaCases.length;
  const arm = order[(index + round) % 4][ordinal % 4];
  return { round:round + 1, index, caseId:lunaCases[index].id, ...lunaArms[arm] };
}
