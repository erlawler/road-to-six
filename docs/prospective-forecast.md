# A forecast before the result

The first [pregame record](../app/data/pregame-first.json) was calculated at 20:47:17 UTC on December 20, 2026, before the scheduled 21:25 UTC kickoff. It uses the Dallas at Los Angeles baseline from the public football snapshot, with every participation control at 100%. No result was available in that snapshot. The source review time is distinct from the capture time. [Capture commit](https://github.com/erlawler/road-to-six/commit/08b31eb2aa45ef3116d042888465eddf36fef5d7) · [Football state](https://road-to-six-erl.erlrickylre.chatgpt.site/api/football).

## Protocol

- Freeze the first eligible observation in the current league week on a successful owner refresh. Exclude byes, stale snapshots, unknown kickoffs, pending prior results and games already underway. No historical fill. The first record predates the automated capture path and is stored in version control.
- Use the unchanged versioned Elo model, snapshot market pair and model blend. A capture records the time of observation, not a vendor quote time or a guaranteed lead time. Controls are illustrative assumptions.
- The [additive table definition](../drizzle/0005_pregame_baselines.sql) creates an empty register on deployment. An existing register is preserved. A separate, append-only game key in D1 prevents replacement on later refreshes. A malformed row or mismatched key counts as an exclusion without hiding other observations. Public reads do not write. An unavailable store is labeled. Neither a missing observation nor an unverified final counts as a loss.
- Require an exact game, venue, opponent and kickoff match, then a later verified final. Score Dallas wins as 1, losses as 0 and ties as 0.5. For each model report the mean squared difference between probability and outcome on the same completed games with paired market data. Lower is better.
- Keep these observations separate from the 544-game retrospective benchmark. A small series cannot establish predictive superiority. A model version change needs a separate cohort and scorer.

Schedule and snapshot prices come from [nflverse game data](https://github.com/nflverse/nfldata), transformed under the [source and display policy](data-licensing-spike.md). This is independent educational analysis.
