import type {ForecastResult,ScenarioControls} from "../lib/forecast.mjs";
import type {ComparisonEvidence} from "../lib/scenario-comparison.mjs";
import type snapshot from "../app/data/nfl-snapshot.json";
export const selectionCases: {id:string; values:Partial<ScenarioControls>; targets:string[]; removeMarket?:boolean}[];
export const selectionModels: string[];
export function selectionInput(index:number): {
  game: (typeof snapshot.schedule)[number]; controls:ScenarioControls; forecast:ForecastResult;
  evidence:ComparisonEvidence[]; rules:string[];
};
export function scoreSelection(index:number, ids:unknown): {valid:boolean;matches:number;possible:number};
