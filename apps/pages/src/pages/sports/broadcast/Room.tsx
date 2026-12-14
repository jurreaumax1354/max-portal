import Notebook from "./Notebook";
import { useEffect, useRef, useState } from "react";
import type { Brief } from "../../../../../../services/sports-data/qualification/brief";
import type { Game } from "../../../../../../services/sports-data/studio/evidence";
import "./room.css";

type Entry = {
  question: string;
  reply: string;
  player: string;
  id: string;
  at: number;
};
type RoomData = {
  film: string | null;
  brief: Brief;
  clip: string | null;
  history: Entry[];
};
const pct = (v: number | null) =>
  v === null ? "—" : `${(v * 100).toFixed(0)}%`;
const titles = [
  "Identity",
  "Pressure stability",
  "Fragmentation",
  "Geometry",
  "Collapse proxy",
  "Coherence spike",
];
export default function Room({
  game,
  launch,
}: {
  game: Game;
  launch: (offset: number, evidence: string) => void;
}) {
  const url = `/api/sports/room?game=${encodeURIComponent(game.id)}`;
  const [data, set] = useState<RoomData>(),
    [period, seek] = useState(0),
    [index, choose] = useState(0),
    [query, edit] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [film, edition] = useState(true),
    [media, missing] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = new AbortController();
    fetch(url, { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => {
        if (!c.signal.aborted)
          fail("Research unavailable. Reopen with an active session.");
      });
    return () => c.abort();
  }, [url]);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [data]);
  if (!data)
    return <p role="status">{error || "Reconstructing the matchup…"}</p>;
  const useFilm = !!data.film && film;
  const { brief: b } = data,
    p = b.players[index],
    team = b.teams.find((t) => t.team === p.teamId)!,
    rival = b.players.find((x) => x.teamId !== p.teamId),
    last = b.simulation.paired.at(-1);
  async function ask(text: string) {
    if (!text.trim() || busy) return;
    wait(true);
    fail("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: b.id, text, player: p.id }),
      });
      if (!r.ok) throw Error(String(r.status));
      const entry = await r.json();
      set(
        (prev) =>
          prev && { ...prev, history: [...prev.history, entry].slice(-40) },
      );
      edit("");
    } catch {
      fail(
        "Unable to save this question. Check access, usage and evidence freshness.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="room20">
      <header>
        <div>
          <small>
            {game.sport} &nbsp; / &nbsp; {game.start.slice(0, 4)} SEASON &nbsp;
            / &nbsp; MATCHUP
          </small>
          <h2>
            {game.away.name} <i>at</i> {game.home.name}
          </h2>
          As of {b.cutoff.slice(0, 10)} · Synthetic evidence
        </div>
        <button
          className="launch"
          onClick={(e) => {
            e.currentTarget.closest(".room20")?.querySelector("video")?.pause();
            launch(b.simulation.paired[period]?.offset ?? 0, b.source);
          }}
        >
          Open Digital Twin ↗
        </button>
      </header>
      <Notebook b={b} index={index} choose={choose} period={period} seek={seek} />
      <div className="columns">
        <div>
          <section className="video20">
            {(useFilm || data.clip) && !media ? (
              <video
                controls
                playsInline
                preload="auto"
                aria-label="Synthetic simulation highlights"
                src={`/api/sports/reel?game=${encodeURIComponent(game.id)}&snapshot=${b.id}${useFilm ? "&edition=film" : ""}`}
                onError={() => missing(true)}
              />
            ) : (
              <p>Replay unavailable · no approved clip</p>
            )}
            <footer>
              <strong>
                {useFilm
                  ? "Ray-traced study · Synthetic motion"
                  : "Simulation highlights · Synthetic · Seed 42"}
              </strong>
              {data.film && data.clip && (
                <button
                  onClick={() => {
                    edition(!film);
                    missing(false);
                  }}
                >
                  {useFilm ? "Watch full simulation" : "Watch film study"}
                </button>
              )}
            </footer>
          </section>
          <article>
            <small>PLAYER RESEARCH</small>
            <h3>
              {b.metric} <em>Unit ranking</em>
            </h3>
            {b.players.map((x, i) => (
              <button
                className="rank"
                key={x.id}
                onClick={() => choose(i)}
                aria-pressed={i === index}
              >
                <b>{x.rank ?? "—"}</b>
                <span>
                  {x.name}
                  <small>
                    {x.team} · {x.position}
                  </small>
                </span>
                <div>
                  <div style={{ width: pct(x.rate ?? 0) }} />
                </div>
                <span>
                  {pct(x.rate)}
                  <small>
                    {x.hits} / {x.n}
                  </small>
                </span>
              </button>
            ))}
            <p>
              First eligible{" "}
              {game.sport === "NFL"
                ? "snap per segment · 20+ yards"
                : "shot per segment · made"}{" "}
              across prior games. Unit evidence, not individual box scores.
            </p>
            <details>
              <summary>
                {p.name} · {p.availability} · {p.n} probes
              </summary>
              {p.probes.map((x) => (
                <p key={x.ref + x.event}>
                  {x.event} · {x.cluster ?? "unlinked"} ·{" "}
                  {x.hit === null ? "unknown" : x.hit ? "hit" : "miss"} ·
                  revision {x.revision} / {x.ref.slice(0, 10)}
                </p>
              ))}
            </details>
          </article>
        </div>
        <div>
          <article className="chat20">
            <small>✦ &nbsp; MAX INTELLIGENCE</small>
            <h3>Ask about {p.name}</h3>
            <p>Guided research · saved to this matchup</p>
            <div className="thread" ref={scroll} aria-live="polite">
              {!data.history.length && (
                <div>
                  Explore player comparisons, team coherence, shared opponents
                  and scenarios using this evidence snapshot.
                </div>
              )}
              {data.history.map((e, i) => (
                <div key={i}>
                  <b>{e.question}</b>
                  {e.reply}
                  <small>
                    {b.players.find((x) => x.id === e.player)?.name} ·{" "}
                    {e.id === b.id ? "Current evidence" : "Earlier snapshot"} /{" "}
                    {e.id.slice(0, 8)}
                  </small>
                </div>
              ))}
            </div>
            <div className="prompts">
              {[
                "Compare players",
                "Explain SICM",
                "Opponents",
                "Scenarios",
                "Forecast status",
                "What changed?",
                "Evidence coverage",
                "Sample size",
              ].map((t) => (
                <button key={t} disabled={busy} onClick={() => ask(t)}>
                  {t}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(query);
              }}
            >
              <input
                aria-label="Research question"
                maxLength={240}
                placeholder="Ask a research question…"
                value={query}
                onChange={(e) => edit(e.target.value)}
              />
              <button
                disabled={busy || !query.trim()}
                aria-label="Send question"
              >
                ↑
              </button>
            </form>
            {error && <p role="alert">{error}</p>}
          </article>
          <article>
            <small>TEAM INTELLIGENCE &nbsp; / &nbsp; SICM-001</small>
            <h3>
              {p.team} <em>CI {team.ci ?? "—"}</em>
            </h3>
            {team.facts.map((x, i) => (
              <div className="dim" key={x.key}>
                <span>{titles[i]}</span>
                <meter
                  min={0}
                  max={5}
                  value={x.score ?? 0}
                  hidden={x.score === null}
                  aria-label={titles[i]}
                />
                <b>{x.score ?? "—"}</b>
              </div>
            ))}
            <details>
              <summary>Measurement history</summary>
              {team.changes.map((x) => (
                <p key={x.key}>
                  {x.key} · change from prior packet: {x.delta ?? "unavailable"}{" "}
                  ·{" "}
                  {x.periods
                    .map(
                      (y) =>
                        `P${y.period} ${y.changed === null ? "unknown" : y.changed ? "changed" : "same"}`,
                    )
                    .join(" / ")}
                </p>
              ))}
              {team.version} · {team.limitation}
            </details>
            <details>
              <summary>
                Matchup vs {rival?.team} · {b.geometry.exclusions.length} shared
                rival(s)
              </summary>
              {b.geometry.base.map((x, i) => (
                <p key={x.name}>
                  {x.name} · support {x.support} · {x.result}{" "}
                  {b.geometry.exclusions.map(
                    (y) => ` / without ${y.rival}: ${y.metrics[i].result}`,
                  )}
                </p>
              ))}
            </details>
            <details>
              <summary>Scenario comparison · {b.audit.gate}</summary>
              <p>
                {last
                  ? `Paired periods ${last.base.join("–")} / trailing-side response ${last.reply.join("–")}`
                  : "Insufficient evidence"}{" "}
                · {b.simulation.config.assumption}. Synthetic only.
              </p>
              {b.audit.models.map((m) => (
                <p key={m.model}>
                  {m.model} · Brier {m.brier?.toFixed(3) ?? "—"} · {m.shortfall}{" "}
                  more eligible games needed for fixture minimum
                </p>
              ))}
              No forecast approved. Benchmark only. For ±0.10 precision at 95%
              under independence, a single Brier mean needs{" "}
              {b.investigation.precision.brier} games under the conservative
              bound. Independence unverified.
            </details>
            <details>
              <summary>Sources & provenance</summary>Evidence: {b.source}
              <br />
              Scenario: {b.simulation.digest}
              <br />
              Archive: {b.audit.archive}
              <br />
              Clip SHA-256: {(useFilm ? data.film : data.clip) ?? "unavailable"}
            </details>
          </article>
        </div>
      </div>
    </section>
  );
}
