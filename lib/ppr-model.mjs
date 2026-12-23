// Shared by the retrospective replay and the pregame comparison. Counts and
// points come only from the three preceding team games, in chronological order.
export const PPR_FEATURES = [
  "intercept", "meanPpr", "meanTargets", "meanCarries", "recordedGames",
  "latestPpr", "latestTargets", "latestCarries", "latestRecorded",
];

export function pprFeatures(weekly) {
  if (weekly?.length !== 3) throw new TypeError("Three prior team games are required");
  const mean = key => weekly.reduce((total, row) => total + row[key], 0) / 3;
  const last = weekly[2];
  return [1, mean("ppr"), mean("targets"), mean("carries"), weekly.filter(g => g.recorded).length,
    last.ppr, last.targets, last.carries, Number(last.recorded)];
}

export function estimatePpr(coefficients, features) {
  if (coefficients?.length !== PPR_FEATURES.length || features?.length !== coefficients.length
    || !coefficients.every(Number.isFinite) || !features.every(Number.isFinite)) throw new TypeError("Invalid PPR model inputs");
  const points = features.reduce((sum, value, i) => sum + value * coefficients[i], 0);
  return Number(Math.max(0, points).toFixed(1));
}

// Rank at display precision so identical visible scores remain tied. A stable
// identifier chooses the featured player and the single retrospective pick.
export const byProjectedPpr = (a, b) => b.points - a.points || a.id.localeCompare(b.id);
