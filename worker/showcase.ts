import { aiTrends } from "./ai-trends";
import bundledSnapshot from "../app/data/nfl-snapshot.json";
import { readFootballState, type FootballState } from "../lib/football-store.mjs";
import { getCurrentMatchup, getSourceHealth } from "../lib/source-health.mjs";
import { comparePlayerUsage, getPlayerUsage } from "../lib/player-usage.mjs";
import { withholdProjection } from "../lib/player-projection.mjs";
import { readGameWeather } from "../lib/game-weather.mjs";

import { readProspective } from "../lib/prospective.mjs";

type Env = { DB?: D1Database };

// Indexed seven-day range. Expose only aggregate outcomes, not spend, user
// activity details, request ids, or prompts. Missing storage is not zero use.
async function readRuntimeSummary(env: Env, now: number) {
  if (!env.DB) return null;
  const from = new Date(now - 7 * 86400000).toISOString();
  const through = new Date(now).toISOString();
  try {
    const row = await env.DB.prepare(`SELECT COUNT(*) AS attempts,
      COUNT(CASE WHEN mode = 'ai' AND validation_status = 'passed' THEN 1 END) AS validated,
      COUNT(CASE WHEN mode = 'deterministic' THEN 1 END) AS fallbacks,
      ROUND(AVG(latency_ms)) AS meanMs
      FROM ai_run_ledger WHERE created_at >= ? AND created_at <= ? AND mode IN ('ai','deterministic')`)
      .bind(from, through).first<{ attempts: number; validated: number; fallbacks: number; meanMs: number | null }>();
    if (!row || ![row.attempts, row.validated, row.fallbacks].every(n => Number.isSafeInteger(n) && n >= 0)
      || row.attempts !== row.validated + row.fallbacks
      || (row.attempts ? row.meanMs === null || !Number.isSafeInteger(row.meanMs) || row.meanMs < 0 : row.meanMs !== null)) return null;
    return { from, through, attempts: row.attempts, validated: row.validated, fallbacks: row.fallbacks, meanMs: row.meanMs };
  } catch {
    return null;
  }
}

export async function readShowcase(env: Env, state?: FootballState) {
  const football = state ?? await readFootballState(env, bundledSnapshot);
  const started = Date.now(), initial = getCurrentMatchup(football, started);
  const [weather, runtime, prospective, daily] = await Promise.all([
    readGameWeather(env, football.snapshot, { verified: initial.status === "verified" }),
    readRuntimeSummary(env, started),
    readProspective(env, football, started),
    aiTrends(env.DB, started),
  ]);
  // Network latency can take a pregame request across kickoff or an input expiry.
  const now = Date.now(), matchup = getCurrentMatchup(football, now);
  const comparison = comparePlayerUsage(football.snapshot, now);
  const usage = matchup.status === "verified" ? comparison : {
    ...comparison, status: "unavailable" as const, matchup: null, teams: [], leaders: [],
    projection: withholdProjection(matchup.reason ?? "Current matchup verification is unavailable."),
    reasons: [matchup.reason ?? "Current matchup verification is unavailable."],
  };
  const gameWeather = !weather.matchup || weather.matchup.id === matchup.game?.id
    ? weather : await readGameWeather(env, football.snapshot, { verified: false });
  return { schemaVersion: "showcase-v1", dataVersion: football.snapshot.dataVersion,
    observedAt: new Date(now).toISOString(), matchup, usage,
    health: { ...getSourceHealth(football, now), runtime, prospective, daily }, weather: gameWeather };
}

export async function readEvidenceTool(name: string, args: Record<string, unknown>, env: Env) {
  const state = await readFootballState(env, bundledSnapshot), now = Date.now();
  if (name === "get_source_health") return { ...getSourceHealth(state, now), runtime: await readRuntimeSummary(env, now) };
  const matchup = getCurrentMatchup(state, now);
  if (name === "get_current_matchup") return matchup;
  if (matchup.status !== "verified") return { status: "unavailable", reason: matchup.reason, matchup };
  if (name === "get_player_usage") return getPlayerUsage(state.snapshot, args.team === "DAL" ? "DAL" : matchup.game!.opponent, now);
  if (name === "compare_players") return comparePlayerUsage(state.snapshot, now);
  if (name === "get_game_day_context") return readGameWeather(env, state.snapshot);
  throw new Error("Unknown evidence tool");
}
