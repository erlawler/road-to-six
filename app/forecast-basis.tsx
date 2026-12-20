import type { ScenarioControls } from "../lib/forecast.mjs";
import { changedAssumptions, forecastMix } from "../lib/scenario-comparison.mjs";

type BasisProps = {
  marketImplied: number | null;
  controls: ScenarioControls;
  opponentStarName?: string;
};

// This evidence belongs to the calculation. Neither ranking nor fallback can remove it.
export function ForecastBasis({ marketImplied, controls, opponentStarName }: BasisProps) {
  const assumptions = changedAssumptions(controls, opponentStarName);
  return (
    <div className="forecast-basis">
      <strong>{forecastMix(marketImplied)}</strong>
      <span>{marketImplied === null
        ? "No market estimate is used."
        : "The market estimate stays fixed when you change the lineup."}</span>
      {assumptions.length > 0 && (
        <span>Assumptions: {assumptions.map(({ name, participation }) => name + " " + participation + "%").join(" · ")}</span>
      )}
    </div>
  );
}
