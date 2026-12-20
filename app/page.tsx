import FootballLab from "./football-lab";
import { requestFootballState } from "@/lib/football-context";
import evaluation from "./data/model-evaluation.json";
import bundled from "./data/nfl-snapshot.json";

export const dynamic = "force-dynamic";

// Only send three records from the audited holdout to the browser.
const replay = {
  asOf: evaluation.asOf,
  version: evaluation.modelVersion,
  source: bundled.sources[0],
  games: [
    ["2025_12_PHI_DAL", "Philadelphia"],
    ["2025_04_GB_DAL", "Green Bay"],
    ["2025_16_LAC_DAL", "LA Chargers"],
  ].map(([id, opponent]) => {
    const record = evaluation.records.find((r) => r.gameId === id);
    if (!record || record.marketProbability == null || record.blendedProbability == null) {
      throw new Error("Missing verified replay record");
    }
    return { id, opponent, date: record.date, football: record.footballProbability,
      market: record.marketProbability, blend: record.blendedProbability, outcome: record.outcome };
  }),
};

export default function Home() {
  return <FootballLab initialFootballState={requestFootballState()} initialTime={Date.now()} replay={replay} />;
}
