import type {ForecastResult,ScenarioControls,ForecastGame} from "../lib/forecast.mjs";
import type {ComparisonEvidence} from "../lib/scenario-comparison.mjs";
export const selectionCases: {id:string; values:Partial<ScenarioControls>; targets:string[]; removeMarket?:boolean}[];
export const selectionModels: string[];
export function selectionInput(index:number): {
  game: ForecastGame & {id:string;week:number;sourceUpdatedAt:string}; controls:ScenarioControls; forecast:ForecastResult;
  evidence:ComparisonEvidence[]; rules:string[]; ratings:Record<string,number>;
};
export function scoreSelection(index:number, ids:unknown): {valid:boolean;matches:number;possible:number};
