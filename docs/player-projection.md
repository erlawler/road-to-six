# Road to Six player projections

**RT6-PPR-1** estimates points for the verified Dallas matchup before kickoff. This is an educational in-house regression using public nflverse inputs. It does not consume FantasyPros data, bookmaker prices, medical information, weather or a language model.

[Try the player lab](https://road-to-six-erl.erlrickylre.chatgpt.site/#fantasy) · [Model and input hashes](../lib/ppr-model-v1.json) · [Scoring code](../lib/ppr-model.mjs) · [Eligibility gates](../lib/player-projection.mjs)

## Four separate answers

| Question | Calculation |
|---|---|
| Who could lead this week? | Rank each team by one-game projected PPR, rounded to tenths. Return every tied leader. Stable ID selects one feature card. |
| Who led recently? | Rank the last three completed team games by total recorded PPR. Each team skips its own bye. |
| What if volume or scoring changed? | Hold historical efficiency constant and change only the requested carries, target share or reception points. |
| How likely is Dallas to win? | The separate [game model](model-card.md) estimates a probability. Player projections never change it. |

## Evidence boundary

Every production read checks the saved material-content digest. Each successful football refresh validates the weekly statistics against independent season totals and checks the published source hashes. The calendar rolls over on Tuesday in Eastern time. The roster limit advances when the first regular-season game in that league week kicks off. A later week's early roster export cannot silently enter the comparison. A player must be active in that roster, listed at QB, RB, WR or TE and have at least one recorded line for that team in its last three completed regular-season games. Trade history stays with the original team. An absent player line contributes zero without establishing participation.

The lab withholds both estimates for failed or stale evidence, a missing side, ineligible game, bye, unresolved kickoff, incomplete logs or conflicting totals. It checks both review age and upstream publication age, capped at seven days for projections. The expiry returned by the comparison tool is the earlier of kickoff or seven days after the oldest source update. A failed estimate can coexist with valid dated history. On a verified final the matchup tool clears the current game until the next league week. Coverage is visible in each ranked table and the dashboard trace. The roster date does not establish game-day availability.

## Model and replay

The order of the predictors is fixed. Use an intercept, three-game means of PPR, targets and carries, number of games with a stat line, then latest PPR, targets, carries and a flag for a latest stat line. Fit a separate ridge regression for each position on 5,589 examples from the 2024 regular season. Minimize squared error plus 10 times the sum of squared non-intercept coefficients, in native units. Coefficients are rounded to eight decimal places before use. Floor the dot product at zero and round to one decimal. [PPR scoring](data-provenance.md#recent-player-production-and-what-if-evidence) gives four points per passing touchdown.

Use 2025 as the held-out season. Reconstruct each team's last three games in date order, use its previous game's active roster and evaluate its next game. Skip the first three games per team. Never select a candidate based on whether they played or scored in the target game. Unrecorded target points count as zero. A pick counts if that single featured player's score equals the team's highest actual PPR at the four positions. A previously absent newcomer can beat every candidate. Tied estimates are ordered by stable ID for both methods. Each error column is the mean absolute difference in points.

| 2025 method | Top scorer in 448 team games | Featured error | Error over 5,663 player estimates |
|---|---:|---:|---:|
| RT6-PPR-1 | 138 (30.8%) | 7.23 | 4.26 |
| Three-game PPR average | 129 (28.8%) | 8.63 | 4.31 |

The model missed the top scorer in 310 team games. The difference of nine hits over one season cannot establish a durable advantage. Corrected archives are retrospective. Historical roster snapshots can differ from the information available before kickoff. In production the eligible roster can advance during a league week. The model ignores matchup strength, play counts, position changes and availability. These results do not describe a live track record, confidence interval or guaranteed score.

## Reproduce the fit

The [source list](../lib/ppr-model-v1.json) contains exact file names, URLs, SHA-256 digests, counts and source-specific rights. Place those five public inputs together outside version control. Use an approved copy of each file matching the recorded hash. Mutable release URLs can change. A mismatch stops the replay and warrants review of a new model version.

```sh
node scripts/replay-player-projection.mjs /path/to/verified-inputs --check
node --test tests/player-projection.test.mjs
```

The [offline script](../scripts/replay-player-projection.mjs) reads only the required fields. It neither fetches inputs nor modifies the model. Omit `--check` to print the aggregate JSON for inspection. The product requires no training files at runtime.

Road to Six transformed [nflverse / nflfastR weekly statistics](https://github.com/nflverse/nflverse-data/releases/tag/stats_player) and [weekly rosters](https://github.com/nflverse/nflverse-data/releases/tag/weekly_rosters) under [CC BY 4.0](https://github.com/nflverse/nflverse-data/blob/main/LICENSE.md). The [nflverse schedule](https://github.com/nflverse/nfldata) retains its separate underlying rights. No FTN data or player imagery is used. No endorsement is implied.
