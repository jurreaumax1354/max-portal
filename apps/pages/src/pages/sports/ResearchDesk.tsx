import { useEffect, useState } from "react";
import {
  openGame,
  restore,
  saveView,
  type Source,
  type View,
} from "../../../../../services/sports-data/studio/workspace";
import {
  verify,
  type Branch,
} from "../../../../../services/sports-data/studio/scenarios";
import { researchDesk } from "../../../../../services/sports-orchestrator/research";
import type { Snapshot } from "../../../../../services/sports-data/nfl-timeline";
import TeamTimeline from "./TeamTimeline";
import ComparisonWorkspace from "./ComparisonWorkspace";
import "./research-desk.css";
const tabs = [
  "Dossier",
  "Simulation",
  "Decisions & accuracy",
  "Replay",
  "Investigations",
  "NFL archive",
];
const key = "max.sports.local.library.v1";
function read() {
  const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (
    !Array.isArray(v) ||
    !v.every(
      (x) =>
        typeof x === "string" &&
        x.length <= 4096 &&
        typeof JSON.parse(x)?.name === "string",
    )
  )
    throw Error("Unreadable local library");
  return v as string[];
}
function detail(title: string, x: unknown) {
  return (
    <details>
      <summary>{title}</summary>
      <pre>{JSON.stringify(x, null, 2)}</pre>
    </details>
  );
}
const dims = [
  "Team identity",
  "Pressure stability",
  "Fragmentation risk",
  "Matchup geometry",
  "Collapse proxy",
  "Coherence spike",
];
const rate = (a: number[] | null) =>
  a ? a.map((x) => (100 * x).toFixed(1) + "%").join(" / ") : "Unavailable";
function Dossier({ v }: { v: View }) {
  const { game, included } = v.cut,
    g = v.run.g;
  return (
    <>
      <div className="rd-pair">
        {[game.home, game.away].map((team, i) => {
          const a = v.run.panels[i];
          return (
            <article key={team.id}>
              <small>
                {i ? "AWAY" : "HOME"}　/　{team.id}
              </small>
              <h2>{team.name}</h2>
              {team.players.map((p) => (
                <details key={p.id}>
                  <summary>
                    {p.name} · {p.position} ·{" "}
                    {p.bulletins.at(-1)?.status ?? "No bulletin"}
                  </summary>
                  <p>
                    Roster: {p.status} · {p.id}
                  </p>
                  {p.bulletins.map((b) => (
                    <p key={b.updated}>
                      {b.updated} · {b.status}
                    </p>
                  ))}
                  <p>
                    Linked period samples:{" "}
                    {
                      included
                        .flatMap((x) => x.packet.segments)
                        .filter((x) => x.unit === p.id).length
                    }
                    . No inferred availability effect.
                  </p>
                </details>
              ))}
              <h3>SICM-001 · CI {a.ci ?? "ABSTAIN · incomplete evidence"}</h3>
              {a.facts.map((x, j) => (
                <div className="rd-stat" key={x.key}>
                  <span>{dims[j]}</span>
                  <span aria-label="Period evidence">
                    {x.sample
                      .map((y) => (y === null ? "?" : y ? "●" : "○"))
                      .join(" ")}
                  </span>
                  <b>{x.score ?? "—"}</b>
                </div>
              ))}
              <p>
                {a.version} · Latest prior game, one point plus true probes. A
                missing period withholds CI.
              </p>
              {detail("Assessment & supporting IDs", a)}
            </article>
          );
        })}
      </div>
      <article>
        <h2>Matched opportunities</h2>
        <p>
          Each row shows home attack / exposure and away attack / exposure.
          Compare like situations only. Support sums the smallest eligible count
          per shared context.
        </p>
        {g.metrics.map((m) => (
          <details key={m.name}>
            <summary>
              {m.name} · {m.pooled.support} matched · {m.pooled.advantage}
            </summary>
            <p>
              {rate(m.pooled.rates)} · denominators{" "}
              {m.pooled.counts.join(" / ")}
            </p>
            <p>
              Clustered: {rate(m.clustered.rates)} · {m.clustered.advantage}
            </p>
            {detail("Contexts, game and opponent exclusions", m)}
          </details>
        ))}
        <p>
          {g.dependency
            ? "Shared opponents · these histories overlap."
            : "No shared opponent identified."}{" "}
          No independent validation.
        </p>
        {detail("Opponent network", g.rivals)}
      </article>
      <article>
        <h2>Source ledger</h2>
        <p>
          {v.cut.namespace} · {v.cut.license} · latest ingestion{" "}
          {v.cut.ageHours ?? "unknown"} hours before cutoff
        </p>
        {included.map((x) => detailRow(x.packet.game, x))}
        {detail("Exclusions & snapshot", {
          digest: v.cut.digest,
          excluded: v.cut.excluded,
          game,
        })}
      </article>
    </>
  );
}
function detailRow(title: string, x: unknown) {
  return <div key={title}>{detail(title, x)}</div>;
}
function Lab({ v }: { v: View }) {
  return (
    <article>
      <h2>Score distributions</h2>
      <p>
        {v.run.config.assumption} Synthetic counts only. Equal weighting of the
        supplied periods is a scenario assumption.
      </p>
      {[v.base, ...(v.run === v.base ? [] : [v.run])].map((x) => (
        <section key={x.output}>
          <h3>
            {x.config.branch} · {x.config.trials} trials · seed {x.config.seed}
          </h3>
          {x.distribution ? (
            <>
              <p>
                Mean home / away:{" "}
                {x.distribution.means.map((n) => n.toFixed(2)).join(" / ")} ·
                Home ahead {x.distribution.outcomes.home} · Away ahead{" "}
                {x.distribution.outcomes.away} · Ties{" "}
                {x.distribution.outcomes.tied}
              </p>
              {detail("Score counts · home:away", x.distribution.scores)}
            </>
          ) : (
            x.reason
          )}
          {detail("Algorithm, assumptions and replay hashes", {
            config: x.config,
            input: x.input,
            output: x.output,
          })}
        </section>
      ))}
      <p>
        Neutral benchmark · {v.run.benchmark.version} ·{" "}
        {v.run.benchmark.means.join(" / ")}
      </p>
    </article>
  );
}
function Evaluation({ v }: { v: View }) {
  return (
    <>
      <article>
        <h2>Decision · {v.gate.action}</h2>
        <p>{v.gate.reason}. No grade or market recommendation.</p>
        {detail("Frozen decision", v.gate)}
      </article>
      <article>
        <h2>Independent scoring check</h2>
        <p>
          Separate synthetic neutral benchmark archive. Two seeds of the same
          model, evaluated on the same three finals. No evidence of skill or
          calibration.
        </p>
        {v.evaluation.groups.map((g) => (
          <section key={g.model}>
            <h3>{g.model}</h3>
            <p>
              {g.eligible} eligible / {g.total} · Brier{" "}
              {g.brier?.toFixed(4) ?? "—"} · log loss{" "}
              {typeof g.logLoss === "number"
                ? g.logLoss.toFixed(4)
                : (g.logLoss ?? "—")}
            </p>
            {detail("Reliability bins", g.bins)}
          </section>
        ))}
        {detail("Historical inputs, results and time boundaries", v.evaluation)}
      </article>
    </>
  );
}
function Tape({ v }: { v: View }) {
  const [i, set] = useState(0),
    t = v.tape,
    e = t?.states[i];
  return (
    <article>
      <h2>Historical event replay</h2>
      {t && e ? (
        <>
          <p>
            {t.game} · {t.health} · synthetic period sequence, not a live feed
          </p>
          <label>
            Through period {e.seq}{" "}
            <input
              id="period"
              type="range"
              min="0"
              max={t.states.length - 1}
              value={i}
              onChange={(x) => set(+x.target.value)}
            />
          </label>
          <h2>{e.score.join(" : ")}</h2>
          <p>
            {e.id} · {e.observed}
          </p>
          <p>
            Mock frame index ·{" "}
            {e.seconds === null ? "Review required" : `${e.seconds} seconds`} ·
            no video recognition
          </p>
          {detail(
            "Segment evidence",
            v.cut.included
              .find((x) => x.packet.game === t.game)
              ?.packet.segments.find((x) => x.id === e.id),
          )}
          {detail("Event ledger", t)}
        </>
      ) : (
        "No contiguous events"
      )}
    </article>
  );
}
export default function ResearchDesk({
  sources,
  entries,
  ephemeral = false,
}: {
  ephemeral?: boolean;
  sources: Source[];
  entries: Snapshot[];
}) {
  const [choice, pick] = useState(0),
    [tab, go] = useState(0),
    [search, find] = useState(""),
    [seed, setSeed] = useState(42),
    [branch, choose] = useState<Branch>("behind"),
    [view, set] = useState<View>(),
    [msg, tell] = useState(""),
    [name, title] = useState(""),
    [text, paste] = useState(""),
    [library, store] = useState<string[]>([]),
    [cmd, ask] = useState("show accuracy"),
    [compare, toggle] = useState(false);
  const [desk] = useState(() =>
    researchDesk({
      workspace: "research",
      role: "analyst",
      entitled: true,
      limit: 25,
    }),
  );
  const source = sources[choice],
    game = source.game;
  useEffect(() => {
    if (ephemeral) return;
    try {
      store(read());
    } catch (e) {
      tell(String(e));
    }
  }, [ephemeral]);
  useEffect(() => {
    let active = true;
    set(undefined);
    openGame(source, seed, branch)
      .then((x) => {
        if (active) set(x);
      })
      .catch((e) => {
        if (active) tell(String(e));
      });
    return () => {
      active = false;
    };
  }, [source, seed, branch]);
  async function act(fn: () => Promise<string>) {
    try {
      tell(await fn());
    } catch (e) {
      tell(String(e));
    }
  }
  function load(raw: string) {
    return act(async () => {
      const r = await restore(sources, raw);
      pick(sources.findIndex((x) => x.game.id === r.cut.game.id));
      choose(r.run.config.branch);
      setSeed(r.run.config.seed);
      go(0);
      return "Reopened · evidence and replay verified";
    });
  }
  const v =
    view?.cut.game.id === game.id &&
    view.run.config.seed === seed &&
    view.run.config.branch === branch
      ? view
      : null;
  return (
    <main className="rd">
      <header>
        <small>MAX-SPORTS　 /　 SYNTHETIC LAB　 /　 OFFLINE</small>
        <h1>Game intelligence</h1>
        <p>Fixture evidence only · No live forecasts · No approved model</p>
        <div className="rd-tools">
          <input
            aria-label="Find team, game or player"
            type="search"
            placeholder="Find team, player or game"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          {sources.map(
            ({ game: g }, i) =>
              [
                g.id,
                g.sport,
                g.home.name,
                g.away.name,
                ...[...g.home.players, ...g.away.players].map((x) => x.name),
              ]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase()) && (
                <button
                  key={g.id}
                  id={g.sport}
                  aria-pressed={i === choice}
                  onClick={() => {
                    pick(i);
                    go(0);
                    tell("");
                  }}
                >
                  {g.sport} · {g.away.name} at {g.home.name}
                </button>
              ),
          )}
        </div>
      </header>
      <nav>
        {(entries.length ? tabs : tabs.slice(0, -1)).map((t, i) => (
          <button
            id={"tab" + i}
            key={t}
            aria-pressed={tab === i}
            onClick={() => {
              go(i);
              tell("");
            }}
          >
            {t}
          </button>
        ))}
      </nav>
      <div role="status">{msg}</div>
      {v && (
        <details>
          <summary>Internal evidence report · synthetic only</summary>
          <p>{game.away.name} at {game.home.name} · {v.cut.cutoff}</p>
          <p>{v.gate.action} · {v.gate.reason}. No independent validation.</p>
          <ul>{v.run.panels.map(panel => (
            <li key={panel.team}>
              {panel.team} · {panel.version} · CI {panel.ci ?? "ABSTAIN"} · {panel.limitation}
            </li>
          ))}</ul>
          <pre>{JSON.stringify({
            edition: "sports-desk-v1",
            scope: "Synthetic research only · no distribution",
            game: v.cut.game.id,
            cutoff: v.cut.cutoff,
            digest: v.digest,
            evidence: v.cut.included.map(({ packet, ref }) => ({
              ref, source: packet.source, revision: packet.revision,
            })),
            panels: v.run.panels,
            scenario: v.run.config,
            decision: v.gate,
          }, null, 2)}</pre>
        </details>
      )}
      {tab === 5 ? (
        <>
          <p>
            Separate WP016 synthetic catalog · IDs are never joined by name.
          </p>
          <button onClick={() => toggle(!compare)}>
            {compare ? "Team timeline" : "Multi-game comparison"}
          </button>
          {compare ? (
            <ComparisonWorkspace entries={entries.map((x) => x.entry)} />
          ) : (
            <TeamTimeline entries={entries} />
          )}
        </>
      ) : (
        <>
          <article>
            <small>
              {game.sport}　 /　 {game.id}　 /　 {game.start.slice(0, 10)}
            </small>
            <h2>
              {game.away.name} at {game.home.name}
            </h2>
            <p>
              As of {source.cutoff} · {v?.cut.included.length ?? "…"} prior
              games · {v?.gate.action ?? "Checking evidence"} ·{" "}
              {v ? "0 of 1 grade eligible" : ""}
            </p>
            <div className="rd-tools">
              <label>
                Period pool{" "}
                <select
                  id="branch"
                  value={branch}
                  onChange={(e) => choose(e.target.value as Branch)}
                >
                  {["all", "behind", "level"].map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </label>
              <label>
                Seed{" "}
                <input
                  id="seed"
                  type="number"
                  min={0}
                  max={4294967295}
                  value={seed}
                  onChange={(e) => setSeed(+e.target.value)}
                />
              </label>
              <button
                id="verify"
                disabled={!v}
                onClick={() =>
                  v &&
                  act(async () => {
                    const r = await verify(v.cut, v.run);
                    return r.reason ?? "Replay verified · " + r.output;
                  })
                }
              >
                Verify replay
              </button>
            </div>
          </article>
          {v && (
            <>
              {tab === 0 && <Dossier v={v} />}
              {tab === 1 && <Lab v={v} />}
              {tab === 2 && <Evaluation v={v} />}
              {tab === 3 && <Tape key={v.digest} v={v} />}
              {tab === 4 && (
                <>
                  <article>
                    <h2>Local investigations</h2>
                    <p>
                      {ephemeral
                        ? "Synthetic references disappear when you leave the Desk. Use fictional names only."
                        : "Save reference-only records in this browser. Copy the JSON to transfer to another instance with the exact catalog."}
                    </p>
                    <div className="rd-tools">
                      <input
                        id="name"
                        aria-label="Investigation name"
                        placeholder="Name this view"
                        value={name}
                        onChange={(e) => title(e.target.value)}
                      />
                      <button
                        id="keep"
                        onClick={() =>
                          act(async () => {
                            const saved = await saveView(name, v),
                              json = JSON.stringify(saved),
                              current = ephemeral ? library : read();
                            if (
                              current.some(
                                (x) => JSON.parse(x).name === saved.name,
                              )
                            )
                              throw Error("Choose a distinct name");
                            const list = [...current, json];
                            if (!ephemeral) localStorage.setItem(key, JSON.stringify(list));
                            store(list);
                            paste(json);
                            return ephemeral ? "Saved for this visit" : "Saved locally";
                          })
                        }
                      >
                        {ephemeral ? "Save for this visit" : "Save locally"}
                      </button>
                    </div>
                    {library.map((x, i) => (
                      <section key={i}>
                        <button onClick={() => load(x)}>
                          Open · {JSON.parse(x).name}
                        </button>{" "}
                        <button onClick={() => paste(x)}>
                          Export reference
                        </button>
                      </section>
                    ))}
                    <textarea
                      id="json"
                      aria-label="Portable JSON reference"
                      rows={5}
                      value={text}
                      onChange={(e) => paste(e.target.value)}
                    />
                    <button id="import" onClick={() => load(text)}>
                      Verify and open reference
                    </button>
                  </article>
                  <article>
                    <h2>BEEMAX · bounded research</h2>
                    <p>
                      Read the current view only. Try “show accuracy” or “show
                      upcoming games”. For this run: simulate {game.away.name}{" "}
                      at {game.home.name} {v.run.config.trials} times. ICV
                      replay:{" "}
                      {source.runtime.verified ? "verified" : "unavailable"} ·{" "}
                      {source.runtime.storage}
                    </p>
                    <input
                      id="command"
                      aria-label="Research command"
                      value={cmd}
                      onChange={(e) => ask(e.target.value)}
                    />
                    <button
                      id="route"
                      onClick={() => {
                        const a = desk.route("research", cmd, v.digest, {
                          home: game.home.name,
                          away: game.away.name,
                          trials: v.run.config.trials,
                        });
                        if (a.unit)
                          go(
                            a.unit === "sports.accuracy"
                              ? 2
                              : a.unit === "sports.simulate"
                                ? 1
                                : 0,
                          );
                        tell(
                          a.result +
                            " · " +
                            a.command +
                            " · " +
                            a.used +
                            "/25 local reads",
                        );
                      }}
                    >
                      Route request
                    </button>
                    {detail("Local audit & runtime", {
                      runtime: source.runtime,
                      requests: desk.history(),
                    })}
                  </article>
                </>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
