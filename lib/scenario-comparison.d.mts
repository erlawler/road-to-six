import type { ForecastGame, ForecastResult, ScenarioControls } from "./forecast.mjs";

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
export function hasSelectionChoice(evidence: ComparisonEvidence[]): boolean;
export type ComparisonScenario = {
  game: ForecastGame;
  ratings: Record<string, number>;
  controls: ScenarioControls;
  forecast: ForecastResult;
};
export function rankedEffects(game: ForecastGame, ratings: Record<string, number>, changed: ReturnType<typeof changedAssumptions>): {
  id: string; key: string; name: string; effect: number; limited: boolean;
}[];
export function instantComparison(evidence: ComparisonEvidence[], scenario?: ComparisonScenario): {
  ids: string[]; basis: "order" | "limit" | "effect";
};
export function validateComparisonSelection(ids: unknown, evidence: ComparisonEvidence[]): ids is string[];
export function selectComparisonEvidence(ids: unknown, evidence: ComparisonEvidence[]): ComparisonEvidence[];

export function formatPointChange(points:number):string;
export function comparisonProbability(value:number,delta:number):string;
