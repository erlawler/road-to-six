import { calculateForecast, DEFAULT_CONTROLS, formatProbability } from "./forecast.mjs";
import { changedAssumptions, forecastMix, formatPointChange, comparisonProbability } from "./scenario-comparison.mjs";

// A closed, in-browser command grammar. Never send the visitor's words to an API.
// Reject the entire request when any clause is unsupported or ambiguous.
const names = new Map(Object.entries({
  dak: "quarterback", "dak prescott": "quarterback", prescott: "quarterback", qb: "quarterback", quarterback: "quarterback",
  lamb: "lamb", ceedee: "lamb", "ceedee lamb": "lamb", "c d lamb": "lamb",
  pickens: "pickens", "george pickens": "pickens", williams: "williams", "javonte williams": "williams",
  defense: "defense", "defensive core": "defense", "dallas defense": "defense",
  opponent: "opponentStar", "opponent star": "opponentStar", "opposing player": "opponentStar",
}));
const help = "Use a name and a percentage in steps of 10 from 0% to 100%. Try “Dak at 50% and defense at 70%”, “why?”, “compare without market” or “reset”.";
const refuse = message => ({ kind:"refuse", message });
export function parseScenarioQuery(text, opponentName) {
  if (typeof text !== "string" || text.length > 180 || /[\u0000-\u001f]/.test(text)) return refuse(help);
  const query = text.toLowerCase().trim().replace(/[?.!]+$/, "").replace(/\s+/g," ").trim();
  if (/\b(bet|bets|betting|wager|stake|parlay|payout|lock|pick|gamble|moneyline|sportsbook|risk|injured|injury|hurt|diagnosis|ruled out|out today|guaranteed)\b|[$€£]/.test(query)) {
    return refuse("I can compare hypothetical participation only. I cannot give wagering advice or verify medical or lineup news.");
  }
  if (/^(reset|start over|back to baseline|reset (all|scenario)|baseline)$/.test(query)) return {kind:"reset"};
  if (/^(why|why did (it|that|the forecast) (move|change)|explain( that| the change| the forecast)?|what changed|show the drivers|compare to baseline)$/.test(query)) return {kind:"explain"};
  if (/^(compare (to |with )?(football only|no market|without (the )?market)|without (the )?market|football only|what if (there is |we have )?no market|remove (the )?market)$/.test(query)) return {kind:"compare"};
  const clauses = query.replace(/^(?:what if |assume |please |now |also |then )+/,"").split(/(?:,\s*(?:and )?| and | & | plus )/);
  if (!clauses.length || clauses.length>6) return refuse(help);
  const changes = {};
  for (const clause of clauses) {
    const part = clause.trim().replace(/^(?:now |set |change |put |assume |the )+/,"");
    const match = /^(.+?) (?:participation )?(?:(?:is |plays |at |to |is at |plays at |played |were at |was at ))?(\d{1,3})(?: ?%| percent)(?: participation)?$/.exec(part);
    if (!match) return refuse(help);
    const key = names.get(match[1]) ?? (opponentName && opponentName.toLowerCase() === match[1] ? "opponentStar" : null);
    if (!key || Object.hasOwn(changes,key) || !/^(?:0|[1-9]0|100)$/.test(match[2])) return refuse(help);
    changes[key] = Number(match[2]);
  }
  return {kind:"adjust", changes};
}

const signed = n => formatPointChange(n * 100);
export function answerScenario(text, { game, ratings, controls }) {
  const parsed = parseScenarioQuery(text,game.opponentStarName);
  if (parsed.kind === "refuse") return parsed;
  const next = parsed.kind === "reset" ? {...DEFAULT_CONTROLS} : { ...controls, ...parsed.changes };
  const forecast = calculateForecast({game,ratings,controls:next});
  const changed = changedAssumptions(next,game.opponentStarName);
  const contributors = changed.map(({name,participation})=> name+" "+participation+"%");
  const base = comparisonProbability(forecast.baselineProbability, forecast.scenarioDelta);
  const estimate = comparisonProbability(forecast.probability, forecast.scenarioDelta);
  let message = contributors.length ? contributors.join(", ") + ". " : "All six assumptions are at 100%. ";
  message += changed.length ? "Dallas moves from " + base + " to " + estimate + " (" + signed(forecast.scenarioDelta) + " percentage points)."
    : "Dallas stays at the " + base + " baseline.";
  const steps = ["Read the selected matchup", "Resolve six controls", "Calculate the baseline and scenario"];
  if (parsed.kind === "compare") {
    const football = calculateForecast({ game:{...game,marketImpliedProbability:null,cowboysMoneyline:null,opponentMoneyline:null},ratings,controls:next });
    message = forecast.marketImplied === null ? "No paired market estimate is available. The current result already uses football only at " + estimate + "."
      : "With the same lineup, football alone gives " + formatProbability(football.probability) + " versus " + estimate + " with the market. The gap is " + signed(football.probability - forecast.probability) + " percentage points. The selected forecast stays unchanged.";
    steps.push("Recalculate without the market");
  } else if (parsed.kind === "explain") {
    message += forecast.marketImplied === null
      ? " The football adjustment is used directly, subject to the model bounds."
      : " The market stays fixed. Football carries 20% of the blend, so a five-point football change normally moves the result one point.";
    steps.push("Read the model weights");
    if (changed.length>1) {
      // Change one control at a time. Individual effects may not add up if a
      // probability bound is reached. Never alter the displayed total.
      const ranked = changed.map(({id,name,participation}) => {
        const isolated = {...DEFAULT_CONTROLS,[id.slice("control_".length)]:participation};
        return { name, effect: calculateForecast({game,ratings,controls:isolated}).scenarioDelta };
      }).sort((a,b)=>Math.abs(b.effect)-Math.abs(a.effect));
      const impacts = ranked.map(item => item.name+" "+signed(item.effect)+" pp");
      message += " The two largest individual effects are " + impacts.slice(0,2).join(" and ") + ".";
      steps.push("Recalculate each change alone. Probability limits and rounding can affect the sum.", ...impacts);
    }
  }
  return { kind:parsed.kind, next, message, steps, mix:forecastMix(forecast.marketImplied), model:forecast.modelVersion };
}
