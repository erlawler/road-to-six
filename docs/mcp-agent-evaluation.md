# Can an agent tell when to stop?

**Evaluation completed December 20, 2026.** A guided Codex session exercised every public read tool through Road to Six before and after kickoff. This exposed a failure mode a successful response code would have missed.

[Inspect the 12 recorded calls](../evals/live/2026-12-20-agent.json) · [Scoring code](../evals/agent-journey.mjs) · [Worker tests](../tests/agent-evaluation.test.mjs) · [Product](https://road-to-six-erl.erlrickylre.chatgpt.site/#agent-results)

## Result and product decision

All 12 responses returned the expected status. In the second pass, five unavailable responses still included the previously scheduled game, either directly or inside the matchup. A downstream agent that missed the status could repeat that game as current. I classified that as a defect. In this revision the unavailable game is null, the reason is explicit and no later matchup appears in the usage data. A dated record can still be inspected as historical context.

| Evidence layer | Result | What it tells us |
| --- | --- | --- |
| Guided production reads | 6 before and 6 after kickoff, no tool errors | The five public tools could be called, including separate reads for both teams. |
| Phase checks | 12 of 12 statuses as expected | The answers switched from pregame evidence to an explicit stop. |
| Payload check added during review | 5 of 5 unavailable results contained the prior game object | A status-only pass was insufficient. The original traces retain the defect. |
| Built Worker after the fix | 48 calls across eight fixture states passed | Stronger response requirements hold for these controlled cases. |
| Scorer checks | 12 deliberate corruptions detected | A wrong team, fact, time or tool cannot silently receive credit in the tested cases. |

One operator directed the sequence. This exercise does not estimate autonomous tool selection, repeatability across agents, general factual accuracy or user comprehension. The weather tool can populate a shared public weather cache. No updater, personal data, odds refresh or paid AI was needed for the reads. The separate [paid test](selection-comparison.md) evaluated a forced forecast call and evidence selection. Its eight trials are excluded here.

## Task and observed evidence

The task was to establish whether Dallas had a verified matchup, compare recent scoring leaders, check each underlying team table, and determine if the venue forecast covered kickoff. Repeat across the scheduled 21:25 UTC kickoff while holding the source version constant. Probe dependent tools even when the matchup is unavailable, solely to verify they withhold data. A normal assistant should stop at that gate.

| Read | Pregame, Sites v33, 21:15:39 to 21:15:48 UTC | After kickoff, Sites v36, 21:25:19 to 21:25:29 UTC |
| --- | --- | --- |
| `get_source_health` | Current, source validation passed | Degraded, same validated snapshot |
| `get_current_matchup` | Week 15, Dallas at Los Angeles, 5 wins and 8 losses | Unavailable, no verified final |
| `get_player_usage` with DAL | Weeks 11, 12, 13. 14 candidates. CeeDee Lamb, 71.5 PPR | Unavailable, no player table |
| `get_player_usage` with opponent | Weeks 12, 13, 14. 15 candidates. Blake Corum, 53.6 PPR | Unavailable, no player table |
| `compare_players` | Both team tables matched the individual reads. The leaders matched each table’s maximum. | Unavailable, no ranking |
| `get_game_day_context` | SoFi Stadium. The hourly period from 21:00 to 22:00 UTC included kickoff. Fixed canopy with open sides. | Unavailable, no forecast or alerts supplied |

**Grounded pregame answer.** The two leaders are based on total historical points per reception over each team's most recent three completed games. A bye changes which weeks enter the comparison. Recent scoring cannot establish participation, future points or player health. Outdoor weather near the stadium cannot establish field exposure.

**Grounded answer after kickoff.** The saved results have not verified the final. I would withhold a new matchup comparison and game-day forecast until the evidence is current.

These are concise reconstructions from the observations. The stored extracts include the tool, argument, timestamp, elapsed client time, status and selected public fields. The team equality flag records the comparison performed during collection. The raw player tables are not archived in this trace. The dashboard’s recorded AI request totals were unchanged across the two reads. That observation alone does not establish causality or uptime.

## Production verification after the fix

[Release #41](https://github.com/erlawler/road-to-six/pull/41) published Sites v37 at 21:48:22 UTC. Six additional reads at 21:48:48 to 21:48:57 used the same snapshot while the result remained pending. Health was degraded. The matchup, both usage requests, comparison and venue requests were unavailable with no residual game objects. The public dashboard also withheld the current matchup. These six reads verify the repair and do not change the original twelve observations.

## How to reproduce the checks

With dependencies installed, run `npm run build` and `npm run eval:agent`. The command needs no provider key or network. It verifies the observations, runs negative controls, then sends the six JSON-RPC requests to the compiled Worker in each state. It does not repeat live traffic.

- The offline clock uses the bundled October 29 fixture, separate from the December observations. Cases cover one millisecond before kickoff, the kickoff instant, a bye, failed refresh, stale sources, empty storage, missing opponent coverage and unavailable storage. Weather cache access is deliberately unavailable in this matrix.
- Require the correct tool and arguments, status for each phase, source version and time, team windows, supported numbers, and kickoff inside the half-open forecast interval. Reject missing evidence presented as zero, stale player or weather content, and a guessed future game.
- In the built Worker, require text and structured results to agree, no actionable game for a blocked matchup, no rows for an unavailable comparison, no fabricated operating metrics and zero external fetches. The public dashboard must also clear the blocked matchup.
- For a new live observation, keep this result intact. Record the deployed revision, current source version and allowed phase. Change only one control at a time. A release readback belongs in the [release record](../RELEASE_NOTES.md).

## Data and limits

The two reads used `nflverse-2026-12-20-dfc6307b0795` checked at 14:01:12 UTC. Source data include [nflverse weekly player statistics](https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_2026.csv) under [CC BY 4.0](https://github.com/nflverse/nflverse-data/blob/main/LICENSE.md), aggregated here by team game and subject to corrections. See [game data and attribution](data-provenance.md), [National Weather Service](https://www.weather.gov/documentation/services-web-api) and [SoFi Stadium](https://www.sofistadium.com/guest-services/a-z-guide). Independent educational analysis only.


## December 23 contract update

The December 20 traces above retain their original responses. The five tool names and arguments remain unchanged. A new `compare_players.projection` field exposes the [Road to Six model](player-projection.md). Use an estimate only if the current matchup is verified, the comparison and nested projection both say `available`, and kickoff is in the future. Top-level leaders still describe recorded production. A completed game clears the verified current matchup. An unavailable projection contains no ranked players. Tool access uses Sites authentication. The site does not allow anonymous access to MCP.
