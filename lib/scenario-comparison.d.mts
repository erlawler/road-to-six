import type { ForecastResult, ScenarioControls } from "./forecast.mjs";

export type ComparisonEvidence = { id: string; text: string };
export function forecastMix(marketImplied: number | null): string;
export function changedAssumptions(controls: ScenarioControls, opponentStarName?: string): {
  id: string; name: string; participation: number;
}[];
export function buildComparisonEvidence(input: {
  forecast: ForecastResult;
  controls: ScenarioControls;
  opponentStarName?: string;
}): ComparisonEvidence[];
export function defaultComparisonSelection(evidence: ComparisonEvidence[]): string[];
export function validateComparisonSelection(ids: unknown, evidence: ComparisonEvidence[]): ids is string[];
export function selectComparisonEvidence(ids: unknown, evidence: ComparisonEvidence[]): ComparisonEvidence[];

export function formatPointChange(points:number):string;
export function comparisonProbability(value:number,delta:number):string;
