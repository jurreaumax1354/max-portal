import Research from "./Research";
import DossierReview, { type DossierView } from "./DossierReview";
import GeometryReview, { type GeometryReviewData } from "./GeometryReview";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useLiveGames, usePlayers, useTeams } from "../../hooks/useSports";
import { AsyncState } from "../../components/AsyncState";
import LeagueFilterBar, { type LeagueFilterValue } from "./LeagueFilterBar";

export default function GameCenter({ research, dossier }: { research?: GeometryReviewData; dossier?: DossierView } = {}) {
  const [investigate, open] = useState(false);
  if (investigate) return <><button onClick={() => open(false)}>Return to games</button><Research /></>;
  if (dossier) return <DossierReview data={dossier} />;
  if (research) return <GeometryReview data={research} />;
  return <><button onClick={() => open(true)}>Open investigations</button><Catalog /></>;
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

function Catalog() {
  const [selectedGame, selectGame] = useState("");
  const games = useLiveGames();
  const teams = useTeams();
  const [selectedLeague, setSelectedLeague] = useState<LeagueFilterValue>("ALL");
  const teamNames = useMemo(() => new Map((teams.data?.teams ?? []).map((team) => [team.id, `${team.city} ${team.name}`])), [teams.data]);
  const allGames = (games.data?.games ?? []).filter((game) => ["league_nfl", "league_nba"].includes(game.leagueId));
  const counts = useMemo(() => ({
    ALL: allGames.length,
    NFL: allGames.filter((game) => game.leagueId.toUpperCase().endsWith("NFL")).length,
    NBA: allGames.filter((game) => game.leagueId.toUpperCase().endsWith("NBA")).length,
  }), [allGames]);
  const visibleGames = selectedLeague === "ALL"
    ? allGames
    : allGames.filter((game) => game.leagueId.toUpperCase().endsWith(selectedLeague));

  const matchup = visibleGames.find(game => game.id === selectedGame);
  return <>
    <div className="page-heading"><div><div className="eyebrow">MAX-SPORTS / DATA</div><h1>Game center<span className="title-dot">.</span></h1><p>Schedules and results from the sports catalog.</p></div></div>
    <LeagueFilterBar selectedLeague={selectedLeague} onSelectLeague={setSelectedLeague} counts={counts} />
    <AsyncState {...games} retry={games.reload} />
    {teams.error && <div className="notice error" role="alert">{teams.error}</div>}
    {games.data && <section className="panel table-wrap"><table><thead><tr><th>League</th><th>Matchup</th><th>Date</th><th>Status</th><th>Score</th><th>Research</th></tr></thead><tbody>
      {visibleGames.map((game) => <tr key={game.id}><td>{game.leagueId.replace("league_", "").toUpperCase()}</td><td>{teamNames.get(game.awayTeamId) ?? game.awayTeamId} at {teamNames.get(game.homeTeamId) ?? game.homeTeamId}</td><td>{new Date(game.gameDate).toLocaleString()}</td><td>{game.status}</td><td>{game.awayScore ?? "—"}–{game.homeScore ?? "—"}</td><td><Link to={{ pathname: "/portal/domains/max-sports/suite/simulations", search: `?${new URLSearchParams({ game: game.id })}` }} aria-label={`Simulate ${teamNames.get(game.awayTeamId) ?? game.awayTeamId} at ${teamNames.get(game.homeTeamId) ?? game.homeTeamId}`}>Simulation</Link>{" "}
        <button aria-expanded={selectedGame === game.id} onClick={() => selectGame(selectedGame === game.id ? "" : game.id)}>Team rosters</button>
      </td></tr>)}
      {!visibleGames.length && <tr><td colSpan={6}>{selectedLeague === "ALL" ? "No games in the catalog yet. Load approved schedule data to populate this view." : `No ${selectedLeague} games in the catalog yet.`}</td></tr>}
    </tbody></table></section>}
    {matchup && <section className="panel sports-gap" aria-label="Matchup rosters">
      <h2>{matchup.season} · {teamNames.get(matchup.awayTeamId) ?? matchup.awayTeamId} at {teamNames.get(matchup.homeTeamId) ?? matchup.homeTeamId}</h2>
      <p>Current catalog only. Historical lineups and game-day availability are unverified.</p>
      {[matchup.awayTeamId, matchup.homeTeamId].map(team => <Roster key={team} team={team} league={matchup.leagueId} name={teamNames.get(team) ?? team} />)}
    </section>}
  </>;
}
