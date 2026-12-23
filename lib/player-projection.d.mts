import type { UsageTeam, UsageComparison } from "./player-usage.mjs";

type RankedPlayer = { id: string; name: string; position: string; points: number };
export type ProjectedTeam = {
  team: string; candidates: number; rosterWeek: number; ranked: RankedPlayer[]; leaders: RankedPlayer[];
};
type ReplayScores = { candidateMae: number; featuredMae: number; hits: number; hitPercent: number };
type Withheld = { status: "unavailable"; reason: string; version: string; teams: [] };
export type PlayerProjection = Withheld | {
  status: "available"; version: string; inputAsOf: string; expiresAt: string; scoring: string; dataVersion: string;
  rosterUrl: string; rosterUpdatedAt: string; method: string; scope: string; teams: ProjectedTeam[];
  replay: { year: number; sides: number; candidates: number; model: ReplayScores; threeGameMean: ReplayScores };
};
export function withholdProjection(reason: string): Withheld;
export function projectionDeadline(snapshot: unknown, kickoffAt: string): number;
export function projectMatchup(snapshot: unknown, matchup: UsageComparison["matchup"], teams: UsageTeam[], now: number): PlayerProjection;
