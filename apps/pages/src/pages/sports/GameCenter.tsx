import { useGovernor } from "../../layouts/GovernorLayout";
import DossierReview, { type DossierData } from "./DossierReview";
import GeometryReview, { type GeometryReviewData } from "./GeometryReview";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useLiveGames, usePlayers, useTeams, type SportsGame } from "../../hooks/useSports";
import { AsyncState } from "../../components/AsyncState";
import LeagueFilterBar, { type LeagueFilterValue } from "./LeagueFilterBar";

import "./game-center.css";

const suite = "/portal/domains/max-sports/suite";
const leagueName = (id: string) => id.replace("league_", "").toUpperCase();
const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Time unavailable";
};

export default function GameCenter({ research, dossier }: { research?: GeometryReviewData; dossier?: DossierData } = {}) {
  const { role } = useGovernor();
  if (dossier) return <DossierReview data={dossier} />;
  if (research) return <GeometryReview data={research} />;
  return <Catalog governor={role === "Governor"} />;
}

function Roster({team, league, name}: {team: string; league: string; name: string}) {
  const players = usePlayers(team, league);
  const rows = players.data?.players.filter(player => player.teamId === team && player.leagueId === league);
  return <article>
    <h3>{name}</h3>
    <AsyncState {...players} retry={players.reload} />
    {rows && (rows.length ? <ul>{rows.map(player => <li key={player.id}>
      {player.fullName} · {player.position || "Position unknown"} · {player.status || "Status unknown"}
    </li>)}</ul> : <p>No roster records available.</p>)}
  </article>;
}

function Catalog({ governor }: { governor: boolean }) {
  const [selectedGame, selectGame] = useState("");
  const [selectedLeague, setSelectedLeague] = useState<LeagueFilterValue>("ALL");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");
  const games = useLiveGames();
  const teams = useTeams();
  const teamNames = new Map((teams.data?.teams ?? []).map(team => [team.id, `${team.city} ${team.name}`]));
  const name = (id: string) => teamNames.get(id) ?? id;
  const title = (game: SportsGame) => `${name(game.awayTeamId)} at ${name(game.homeTeamId)}`;
  const allGames = (games.data?.games ?? []).filter(game => ["league_nfl", "league_nba"].includes(game.leagueId));
  const counts = {
    ALL: allGames.length,
    NFL: allGames.filter(game => game.leagueId === "league_nfl").length,
    NBA: allGames.filter(game => game.leagueId === "league_nba").length,
  };
  const statuses = [...new Set(allGames.map(game => game.status))].sort();
  const statusesForFilter = status && !statuses.includes(status) ? [...statuses, status] : statuses;
  const invalidRange = Boolean(from && through && from > through);
  const visibleGames = allGames.filter(game => {
    const day = new Date(game.gameDate);
    const utcDate = Number.isFinite(day.getTime()) ? day.toISOString().slice(0, 10) : "";
    return !invalidRange &&
      (selectedLeague === "ALL" || leagueName(game.leagueId) === selectedLeague) &&
      (!status || game.status === status) &&
      (!(from || through) || (utcDate && (!from || utcDate >= from) && (!through || utcDate <= through)));
  });
  const matchup = visibleGames.find(game => game.id === selectedGame);
  const now = Date.now();
  const nextGames = visibleGames.filter(game => Date.parse(game.gameDate) >= now &&
    /^(scheduled|upcoming|pre|pre-game|not started)$/i.test(game.status.trim()))
    .sort((a, b) => Date.parse(a.gameDate) - Date.parse(b.gameDate)).slice(0, 3);
  const freshness = games.error
    ? games.data ? "Last successful catalog" : "Catalog unavailable"
    : games.loading ? "Loading catalog" : "Catalog connected";

  return <div className="game-center">
    <header className="game-center__hero">
      <div className="game-center__brand"><span aria-hidden="true" /> MAX-SPORTS</div>
      <h1>Game Center</h1>
      <p>Explore the game catalog, open matchup research and follow the evidence.</p>
      <span className="game-center__badge">{freshness}</span>
    </header>

    <div className="game-center__controls" aria-label="Catalog controls" role="group">
      <LeagueFilterBar selectedLeague={selectedLeague} onSelectLeague={setSelectedLeague} counts={games.data ? counts : undefined} />
      <div className="game-center__filters">
        <label>From (UTC)<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
        <label>Through (UTC)<input type="date" value={through} onChange={event => setThrough(event.target.value)} /></label>
        <label>Status<select value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {statusesForFilter.map(value => <option key={value}>{value}</option>)}
        </select></label>
        <button type="button" disabled={games.loading || games.refreshing} onClick={() => { games.reload(); teams.reload(); }}>
          {games.refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>
    </div>

    <div className="game-center__grid">
      <section className="game-center__panel game-center__catalog">
        <span className="game-center__kicker">01 / Schedule</span>
        <h2>Upcoming Games &amp; Results</h2>
        <p>NFL and NBA · Recent catalog records · Display times are local</p>
        {invalidRange && <p role="alert">Choose an end date on or after the start date.</p>}
        <AsyncState {...games} retry={games.reload} />
        {teams.error && <p role="status">Team details unavailable. Catalog identifiers are shown when names are missing.</p>}
        {games.data && !invalidRange && (visibleGames.length ? <div className="game-center__table" role="region" aria-label="Game schedule" tabIndex={0}>
          <table><thead><tr><th>League</th><th>Matchup</th><th>Date / time</th><th>Venue</th><th>Status</th><th>Score</th><th>Source and update</th><th>Research</th></tr></thead>
            <tbody>{visibleGames.map(game => <tr key={game.id}>
              <td><span className="game-center__badge">{leagueName(game.leagueId)}</span></td>
              <td><strong>{title(game)}</strong></td>
              <td>{dateLabel(game.gameDate)}</td><td>Unavailable</td><td>{game.status || "Unknown"}</td>
              <td>{game.awayScore ?? "—"}–{game.homeScore ?? "—"}</td>
              <td>{game.sourceId ?? "Source unknown"}{game.sourceEventId && <> · Event {game.sourceEventId}</>}<br />Source updated: {game.sourceUpdatedAt ? dateLabel(game.sourceUpdatedAt) : "Unknown"}<br />Received: {game.lastIngestedAt ? dateLabel(game.lastIngestedAt) : "Unknown"}</td>
              <td><div className="game-center__actions">
                <Link to={{ pathname: `${suite}/simulations`, search: `?${new URLSearchParams({ game: game.id })}` }} aria-label={`Simulate ${title(game)}`}>Simulation</Link>
                <button type="button" aria-expanded={selectedGame === game.id} onClick={() => selectGame(selectedGame === game.id ? "" : game.id)}>Team rosters</button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="game-center__empty" role="status">
          <strong>{from || through || status ? "No games match these filters" : selectedLeague === "ALL" ? "No games in the catalog yet" : `No ${selectedLeague} games in the catalog yet`}</strong>
          <p>{from || through || status ? "Change the date range or status to widen the search." : "Approved schedule records will appear here when available."}</p>
        </div>)}
        {matchup && <section className="game-center__rosters" aria-label="Matchup rosters">
          <h3>{matchup.season} · {title(matchup)}</h3>
          <p>Current catalog only. Historical lineups and game-day availability are unverified.</p>
          <div>{[...new Set([matchup.awayTeamId, matchup.homeTeamId])].map(team => <Roster key={team} team={team} league={matchup.leagueId} name={name(team)} />)}</div>
        </section>}
      </section>

      <aside className="game-center__panel game-center__intel">
        <span className="game-center__kicker">02 / Research</span>
        <h2>Game Intelligence</h2>
        <p>{matchup ? title(matchup) : "Open a game's rosters from the schedule or explore the offline research workspace."}</p>
        <Link to={`${suite}/desk`}>Open Intelligence Desk <span aria-hidden="true">↗</span></Link>
        <p>Desk examples use synthetic evidence.</p>
        {governor && <Link to={`${suite}/review`}>Open investigations <span aria-hidden="true">↗</span></Link>}
      </aside>

      <section className="game-center__panel">
        <span className="game-center__kicker">03 / Coverage</span><h2>League Overview</h2>
        <p>Records returned by the catalog, not league totals.</p>
        <dl className="game-center__counts">
          <div><dt>NFL</dt><dd>{games.data ? counts.NFL : "—"}</dd></div>
          <div><dt>NBA</dt><dd>{games.data ? counts.NBA : "—"}</dd></div>
        </dl>
      </section>

      <section className="game-center__panel">
        <span className="game-center__kicker">04 / Next on the schedule</span><h2>Top Matchups</h2>
        <p>Next scheduled games in the current filters, by start time.</p>
        {nextGames.length ? <ul>{nextGames.map(game => <li key={game.id}><strong>{title(game)}</strong><br />{dateLabel(game.gameDate)}</li>)}</ul>
          : <p>{games.data ? "No upcoming matchups in this view." : "Matchups unavailable until the catalog loads."}</p>}
      </section>

      <section className="game-center__panel">
        <span className="game-center__kicker">05 / MAX-SIM</span><h2>Simulation &amp; Prediction</h2>
        <p>Simulations use synthetic baselines. They are not calibrated forecasts.</p>
        <div className="game-center__actions">
          <Link to={`${suite}/simulations`}>Simulations</Link><Link to={`${suite}/predictions`}>Predictions</Link>
        </div>
      </section>

      <section className="game-center__panel">
        <span className="game-center__kicker">06 / Evaluation</span><h2>Performance Snapshot</h2>
        <p>Performance metrics are not shown here. Review coverage and eligible results in Accuracy.</p>
        <Link to={`${suite}/accuracy`}>Open Accuracy <span aria-hidden="true">↗</span></Link>
      </section>
    </div>
  </div>;
}
