import type { ProjectedTeam, PlayerProjection } from "@/lib/player-projection.mjs";
import type { UsageTeam } from "@/lib/player-usage.mjs";
import { evidenceTime, numberLabel } from "./showcase-format";

function ProjectedPlayer({ side, team }: { side: ProjectedTeam; team: UsageTeam }) {
  const top = side.leaders[0];
  const player = team.players.find(p => p.id === top.id)!;
  return <article className="fantasy-player-card projected-player">
    <div className="fantasy-card-label"><span>{team.teamName}</span><span>{top.position}</span></div>
    <h3>{top.name}</h3>
    <div className="fantasy-points"><strong>{numberLabel(top.points)}</strong><span>projected PPR points</span></div>
    {side.leaders.length > 1 && <p className="usage-tie">Joint leaders include {side.leaders.map(p => p.name).join(", ")}. Stable player ID breaks the display tie.</p>}
    <p className="projection-history">Week {side.rosterWeek} roster · Games {team.weeks.map(w => "W" + w).join(", ")}</p>
    <dl className="usage-facts">
      <div><dt>PPR per game</dt><dd>{numberLabel(player.perGamePpr)}</dd></div>
      <div><dt>Total targets</dt><dd>{player.targets}</dd></div>
      <div><dt>Total carries</dt><dd>{player.carries}</dd></div>
    </dl>
    <details className="usage-game-trace">
      <summary>View {side.ranked.length} ranked players for {side.team}</summary>
      <p>{side.ranked.length} of {side.candidates} eligible players on the Week {side.rosterWeek} active roster had a recorded stat line in the window.</p>
      <table className="projection-table">
        <caption className="sr-only">{team.teamName} pregame PPR estimates and recent averages</caption>
        <thead><tr><th scope="col">Player</th><th scope="col">Avg.<br />PPR</th><th scope="col">Est.<br />PPR</th></tr></thead>
        <tbody>{side.ranked.map(row => <tr key={row.id}>
          <th scope="row">{row.name} <small>{row.position}</small></th>
          <td>{numberLabel(team.players.find(p => p.id === row.id)?.perGamePpr)}</td>
          <td><strong>{numberLabel(row.points)}</strong></td>
        </tr>)}</tbody>
      </table>
    </details>
  </article>;
}

export function ProjectionView({ projection, teams }: { projection: PlayerProjection; teams: UsageTeam[] }) {
  if (projection.status === "unavailable") return <p className="showcase-unavailable" role="status"><strong>Pregame estimates withheld. </strong>{projection.reason}</p>;
  const { model, threeGameMean, year, sides, candidates } = projection.replay;
  const [dallas, opponent] = projection.teams;
  return <>
    <div className="fantasy-comparison-grid" role="group" aria-label="Projected PPR leaders">
      <ProjectedPlayer side={dallas} team={teams[0]} />
      <div className="fantasy-versus" aria-hidden="true">VS</div>
      <ProjectedPlayer side={opponent} team={teams[1]} />
    </div>
    <div className="projection-evidence">
      <p><strong>How close were the estimates?</strong> In a {year} replay, the model picked a top scorer in {model.hits} of {sides} team games ({model.hitPercent}%). The average absolute error for those featured players was {model.featuredMae} PPR points.</p>
      <details>
        <summary>Check the model and baseline</summary>
        <p><strong>{projection.version}</strong> uses a separate regression for each position, fitted on 2024 results. It weighs each player’s average and latest PPR points, targets and carries, plus how often they recorded a stat line. Byes are skipped. A game without a player stat line counts as zero.</p>
        <p>The comparison uses the verified roster week on each card. Active-roster quarterbacks, running backs, wide receivers and tight ends qualify with at least one recorded line. Estimates stop at kickoff. The model does not account for confirmed availability, opponent strength, team changes or weather. A player returning to the lineup can beat every ranked player.</p>
        <table className="projection-table">
          <caption>2025 retrospective · {sides} team games · {candidates.toLocaleString("en-US")} player estimates</caption>
          <thead><tr><th scope="col">Method</th><th scope="col">Top scorer</th><th scope="col">Featured error</th><th scope="col">All players’ error</th></tr></thead>
          <tbody>{[model, threeGameMean].map((result, i) => <tr key={i}><th scope="row">{i ? "Three-game average" : "Road to Six"}</th>
            <td>{result.hits} ({result.hitPercent}%)</td><td>{numberLabel(result.featuredMae, 2)}</td><td>{numberLabel(result.candidateMae, 2)}</td></tr>)}</tbody>
        </table>
        <p>Errors are mean absolute differences in PPR points. The replay uses the prior game’s roster and three earlier team games. A newer roster can enter the weekly comparison once the league week starts. One player per team is scored against all actual eligible scorers, including newcomers. Points are floored at zero and rounded to tenths for the model. Ties use stable player ID order. Corrected archives can differ from what was available at kickoff. This single-season replay cannot establish future accuracy.</p>
        <p>Source files can change after review. <a href={projection.rosterUrl} target="_blank" rel="noreferrer">nflverse weekly roster</a> updated {evidenceTime(projection.rosterUpdatedAt)}. Model inputs verified {evidenceTime(projection.inputAsOf)}. Road to Six uses no FantasyPros feed or generative AI for player estimates.</p>
      </details>
    </div>
  </>;
}
