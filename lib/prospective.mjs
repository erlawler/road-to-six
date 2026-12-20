import { calculateForecast, MODEL_VERSION } from "./forecast.mjs";
import { cowboysSeasonState } from "./season-state.mjs";
import first from "../app/data/pregame-first.json" with { type: "json" };

// One observation per game. Only the existing owner refresh is allowed to
// capture. Visitors never write observations or supply model inputs here.
const table = "CREATE TABLE IF NOT EXISTS pregame_baselines (game_id TEXT PRIMARY KEY, observation TEXT NOT NULL)";
const time = value => typeof value === "string" ? Date.parse(value) : NaN;
const validLine = v => v === null || (Number.isFinite(v) && Math.abs(v) >= 100 && Math.abs(v) <= 10000);
export function verifyObservation(row) {
  if (!row || !(time(row.sourceChecked) <= time(row.capturedAt) && time(row.capturedAt) < time(row.kickoffAt))
    || time(row.capturedAt) - time(row.sourceChecked) > 7 * 86400000
    || !Number.isInteger(row.week) || row.week < 1 || row.week > 18
    || !/^[A-Z]{2,3}$/.test(row.opponent) || !["away", "home", "neutral"].includes(row.venue)
    || !/^\d{4}_\d{2}_[A-Z]{2,3}_[A-Z]{2,3}$/.test(row.gameId)
    || !/^nflverse-\d{4}-\d{2}-\d{2}-[a-f0-9]{12}$/.test(row.dataVersion)
    || ![row.dallasElo, row.opponentElo].every(Number.isFinite)
    || ![row.dallasLine, row.opponentLine].every(validLine)
    || row.model !== MODEL_VERSION) return false;
  const result = calculateForecast({
    game: { opponent: row.opponent, venue: row.venue, cowboysMoneyline: row.dallasLine, opponentMoneyline: row.opponentLine },
    ratings: { DAL: row.dallasElo, [row.opponent]: row.opponentElo },
  });
  const equal = (a, b) => b === null ? a === null : Number.isFinite(a) && Math.abs(a - b) < 1e-10;
  return equal(row.blend, result.probability) && equal(row.market, result.marketImplied) && equal(row.football, result.footballOnly);
}

export function observe(snapshot, now) {
  const season = cowboysSeasonState(snapshot, now);
  const game = season.nextGame;
  if (!season.current || season.status !== "upcoming" || !game || season.calendarWeek !== game.week
    || snapshot.manifest?.validationStatus !== "passed" || game.id === first.gameId) return null;
  const f = calculateForecast({ game, ratings: snapshot.ratings });
  const row = {
    capturedAt: new Date(now).toISOString(), asOf: snapshot.asOf, sourceChecked: snapshot.season.verifiedAt,
    dataVersion: snapshot.dataVersion, gameId: game.id, week: game.week, kickoffAt: game.kickoffAt,
    opponent: game.opponent, venue: game.venue, dallasElo: snapshot.ratings.DAL, opponentElo: snapshot.ratings[game.opponent],
    dallasLine: game.cowboysMoneyline, opponentLine: game.opponentMoneyline,
    model: f.modelVersion, football: f.footballOnly, market: f.marketImplied, blend: f.probability,
  };
  return verifyObservation(row) ? row : null;
}

export async function recordPregame(db, snapshot, now) {
  const observation = observe(snapshot, now);
  if (!observation) return "outside_window";
  await db.prepare(table).run();
  const r = await db.prepare(`INSERT INTO pregame_baselines (game_id, observation)
    SELECT ?, ? WHERE EXISTS (SELECT 1 FROM football_state WHERE id = 1 AND data_version = ? AND last_error IS NULL)
    AND julianday('now') < julianday(?) ON CONFLICT(game_id) DO NOTHING`)
    .bind(observation.gameId, JSON.stringify(observation), observation.dataVersion, observation.kickoffAt).run();
  return r.meta.changes ? "recorded" : "unchanged";
}

export function gradeObservations(state, rows, now) {
  const seen = new Set();
  const games = [];
  let invalid = 0;
  const current = state.update.status === "ready" && state.snapshot.manifest.validationStatus === "passed";
  for (const row of rows) {
    const game = state.snapshot.schedule.find(g => g.id === row?.gameId);
    if (!verifyObservation(row) || seen.has(row.gameId) || time(row.capturedAt) > now) { invalid++; continue; }
    seen.add(row.gameId);
    const confirmed = current && game?.opponent === row.opponent && game.week === row.week && game.venue === row.venue
      && time(game.kickoffAt) === time(row.kickoffAt) && time(game.kickoffAt) < time(state.snapshot.season.verifiedAt)
      && time(state.snapshot.season.verifiedAt) <= now && game.status === "final"
      && [game.cowboysScore, game.opponentScore].every(n => Number.isInteger(n) && n >= 0);
    const outcome = confirmed ? (1 + Math.sign(game.cowboysScore - game.opponentScore)) / 2 : null;
    games.push({ week: row.week, opponent: row.opponent, capturedAt: row.capturedAt, kickoffAt: row.kickoffAt,
      dataVersion: row.dataVersion, model: row.model, football: row.football, market: row.market, blend: row.blend, outcome });
  }
  const paired = games.filter(g => g.outcome !== null && g.market !== null);
  const brier = key => paired.length ? paired.reduce((sum, g) => sum + (g[key] - g.outcome) ** 2, 0) / paired.length : null;
  return { games, invalid, paired: paired.length, football: brier("football"), market: brier("market"), blend: brier("blend") };
}

export async function readProspective(env, state, now) {
  let rows = [], available = false;
  if (env.DB) {
    try {
      const data = await env.DB.prepare("SELECT game_id, observation FROM pregame_baselines ORDER BY game_id LIMIT 18").all();
      if (!Array.isArray(data.results) || data.success === false) throw new Error("Pregame read failed");
      // Invalid rows count as exclusions. One damaged row must not hide all
      // other verified observations or turn an outage into a healthy empty set.
      rows = data.results.map(r => {
        try {
          const parsed = JSON.parse(r.observation);
          return parsed?.gameId === r.game_id ? parsed : null;
        } catch { return null; }
      });
      available = true;
    } catch {
      // Keep the published observation visible while reporting the failed read.
    }
  }
  return { ...gradeObservations(state, [first, ...rows], now), available };
}
