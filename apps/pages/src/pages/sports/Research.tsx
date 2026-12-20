import { useState, useEffect, useMemo } from "react";
import { api } from "../../api/client";
import {
  differences,
  sensitivity,
  type ResearchGame,
} from "../../../../../services/sports-data/investigation";
import { simulateSequence } from "../../../../../services/sports-data/twin";
import { Twin } from "./Twin";
import "./research.css";
type Grant = {
  id: string;
  tenant: string;
  game: string;
  snapshot: string;
  cutoff: string;
  monitor: number;
  expires: number;
};
type Packet = {
  game: ResearchGame;
  saved: { id: string; digest: string; state: string; name: string }[];
};
const endpoint = "/sports/research/";
const query = (g: Grant) =>
  "?" +
  new URLSearchParams({ grant: g.id, tenant: g.tenant, snapshot: g.snapshot });
const get = (g: Grant) => api<Packet>("/api" + endpoint + "review" + query(g));
export default function Research({
  localFilms = false,
}: {
  localFilms?: boolean;
}) {
  const [grants, list] = useState<Grant[]>([]),
    [idx, choose] = useState(0),
    [notice, msg] = useState("Checking research access…");
  useEffect(() => {
    api<{ grants: Grant[] }>("/api" + endpoint + "catalog")
      .then((r) => {
        list(r.grants);
        msg("No eligible snapshots.");
      })
      .catch((e) => msg(e.message));
  }, []);
  const grant = grants[idx];
  return (
    <main className="ri">
      <header className="ri-row">
        <b>
          MAX<span>/</span>SPORTS
        </b>
        <small>GAME CENTER　 /　 RESEARCH</small>
        {grant && (
          <select
            aria-label="Game and cutoff"
            value={idx}
            onChange={(e) => choose(+e.target.value)}
          >
            {grants.map((g, i) => (
              <option key={g.id} value={i}>
                {localFilms ? (g.game === "court" ? "NBA" : "NFL") : g.game} ·{" "}
                {g.cutoff.slice(0, 16).replace("T", " ")} UTC · {g.tenant}
              </option>
            ))}
          </select>
        )}
      </header>
      {grant ? (
        <Review
          key={grant.id}
          g={grant}
          previous={grants.find(
            (a) =>
              a.game === grant.game &&
              a.tenant === grant.tenant &&
              a.cutoff < grant.cutoff,
          )}
        />
      ) : (
        <p>{notice}</p>
      )}
    </main>
  );
}
function Review({ g, previous }: { g: Grant; previous?: Grant }) {
  const [data, set] = useState<Packet>(),
    [before, prior] = useState<ResearchGame>(),
    [ok, allow] = useState(false),
    [films, setFilms] = useState(false),
    [error, fail] = useState("");
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const d = await get(g);
        if (!live) return;
        set(d);
        if (previous) prior((await get(previous)).game);
        if (g.monitor) {
          const r = await api<{
            snapshot: string;
            digest: string;
            health: string;
            tenant: string;
            expires: number;
            protocol: string;
            filmAvailable: boolean;
          }>("/api" + endpoint + "monitor" + query(g));
          if (live) setFilms(r.filmAvailable);
          if (live)
            allow(
              r.protocol === "max-sports-monitor-v1" &&
                r.snapshot === g.snapshot &&
                r.digest === d.game.digest &&
                r.tenant === g.tenant &&
                r.expires > Date.now() &&
                r.health === "research",
            );
        }
      } catch (e) {
        if (live) fail(String(e));
      }
    }
    void load();
    const timer = setInterval(() => {
      if (Date.now() >= g.expires) fail("Access expired");
      else void load();
    }, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [g, previous]);
  if (error || !data) return <p>{error || "Reconstructing snapshot…"}</p>;
  return (
    <Desk
      data={data}
      g={g}
      before={before}
      monitor={ok}
      local={films}
      refresh={async () => set(await get(g))}
    />
  );
}
const initial = {
  seed: 123,
  branch: "baseline" as "baseline" | "opponent",
  clock: 0,
  camera: "Tactical",
  omit: "",
  player: "",
  questions: [] as string[],
};
function Desk({
  data,
  g,
  before,
  monitor,
  local,
  refresh,
}: {
  data: Packet;
  g: Grant;
  before?: ResearchGame;
  monitor: boolean;
  local: boolean;
  refresh: () => Promise<void>;
}) {
  const { game: d, saved } = data;
  const [state, update] = useState(initial),
    [name, title] = useState(""),
    [note, say] = useState(""),
    [question, ask] = useState(""),
    [revision, bump] = useState(0);
  const patch = (p: Partial<typeof initial>) => update((s) => ({ ...s, ...p }));
  const { seed, branch, player, camera, omit, clock } = state;
  const players = Array.from(
    new Set(d.facts.flatMap((f) => (f.player ? [f.player] : []))),
  ).sort();
  const match = useMemo(() => sensitivity(d.exposures, d.teams), [d]);
  const trials = useMemo(
    () =>
      d.synthetic
        ? (["baseline", "opponent"] as const).map((b) =>
            simulateSequence(d, seed, b, omit),
          )
        : [],
    [d, seed, omit],
  );
  const seq = trials[branch === "baseline" ? 0 : 1];
  let delta: ReturnType<typeof differences> | undefined;
  try {
    if (before) delta = differences(before, d);
  } catch {
    delta = undefined;
  }
  const citations = (ids: string[]) =>
    ids.map((id, i) => (
      <a
        key={id + i}
        href={"#fact-" + id}
        onClick={() => {
          patch({ player: "" });
          const details = document.getElementById(
            "records",
          ) as HTMLDetailsElement;
          details.open = true;
        }}
      >
        [{d.facts.findIndex((f) => f.id === id) + 1}]{" "}
      </a>
    ));
  async function save() {
    try {
      await api("/api" + endpoint + "save" + query(g), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, state, digest: d.digest }),
      });
      await refresh();
      say("Saved");
    } catch (e) {
      say(String(e));
    }
  }
  function answer(q: string) {
    const dim = /pressure/i.test(q)
      ? "PS"
      : /risk/i.test(q)
        ? "FR"
        : /geometry/i.test(q)
          ? "MG"
          : /identity/i.test(q)
            ? "TI"
            : /collapse/i.test(q)
              ? "CP"
              : /spike/i.test(q)
                ? "CSP"
                : "";
    if (dim)
      return d.panels.map((p) => {
        const r = p.results.find((r) => r.dimension === dim)!;
        return (
          <p key={p.team}>
            {p.team} · {r.explanation} {citations(r.evidence)}
          </p>
        );
      });
    const ids = d.facts.filter(
      (f) => f.player && q.toLowerCase().includes(f.player.toLowerCase()),
    );
    return ids.length
      ? ids.map((f) => (
          <p key={f.id}>
            {f.player} · {f.field}: {JSON.stringify(f.value)}{" "}
            {citations([f.id])}
          </p>
        ))
      : "No supported evidence lookup. Ask about identity, pressure, risk, geometry, collapse, spike or a listed player ID.";
  }
  return (
    <>
      <div className="ri-row">
        <h1>
          {d.league}　{d.teams.join("　/　").toUpperCase()}
        </h1>
        <small>
          {d.season} · {d.game} ·{" "}
          {d.synthetic ? "Synthetic research" : "Unqualified evidence"} · No
          forecast
        </small>
      </div>
      <div className="ri-row">
        <input
          aria-label="Investigation name"
          placeholder="Name this investigation"
          maxLength={100}
          value={name}
          onChange={(e) => title(e.target.value)}
        />
        <button disabled={!name.trim()} onClick={save}>
          Save
        </button>
        <select
          aria-label="Reopen"
          value=""
          onChange={(e) => {
            const s = saved.find((a) => a.id === e.target.value);
            if (s && s.digest === d.digest) {
              update({ ...initial, ...JSON.parse(s.state) });
              title(s.name);
              bump((v) => v + 1);
              say("Reopened");
            }
          }}
        >
          <option value="">Reopen saved ({saved.length})</option>
          {saved.map((s) => (
            <option value={s.id} key={s.id} disabled={s.digest !== d.digest}>
              {s.name} · {s.id.slice(0, 6)}
            </option>
          ))}
        </select>
        <small role="status">{note}</small>
      </div>
      <div className="ri-grid">
        <section>
          <h2>Simulation / Digital Twin</h2>
          <div className="ri-row">
            {(["baseline", "opponent"] as const).map((b) => (
              <button
                key={b}
                aria-pressed={branch === b}
                onClick={() => patch({ branch: b, clock: 0 })}
              >
                {b === "baseline" ? "Baseline" : "Opponent response"}
              </button>
            ))}
            <label>
              Seed{" "}
              <input
                type="number"
                min={1}
                max={2147483647}
                value={seed}
                onChange={(e) =>
                  patch({
                    seed: Math.min(
                      2147483647,
                      Math.max(1, Math.floor(+e.target.value)),
                    ),
                    clock: 0,
                    camera: "Tactical",
                  })
                }
              />
            </label>
          </div>
          {seq && monitor ? (
            <Twin
              key={`${branch}-${revision}-${seed}-${omit}`}
              league={d.league}
              seq={seq}
              clock={clock}
              camera={camera}
              view={(camera) => patch({ camera })}
              seek={(clock) => patch({ clock })}
              film={
                local && seed === 123 && !omit
                  ? `/api/sports/research/film${query(g)}&branch=${branch}&digest=${d.digest}`
                  : ""
              }
            />
          ) : (
            <p>
              Playback unavailable · Check access, common support and both CI
              panels.
            </p>
          )}
          <div className="ri-row">
            {trials.map(
              (t) =>
                t && (
                  <strong key={t.branch}>
                    {t.branch}　{t.events[5].score.join(" : ")}
                  </strong>
                ),
            )}
            <select
              aria-label="Lineup sensitivity"
              value={omit}
              onChange={(e) =>
                patch({ omit: e.target.value, camera: "Tactical", clock: 0 })
              }
            >
              <option value="">All exposure</option>
              {players.map((p) => (
                <option key={p} value={p}>
                  Omit {p}
                </option>
              ))}
            </select>
          </div>
          <small>
            Stress assumption: own attack disruption vs opposing defense rate.
            Every uninterrupted possession scores {d.league === "NFL" ? 6 : 2}.
            Omission removes historical samples only.
          </small>
          {seq && (
            <details>
              <summary>Possession log · {seq.version}</summary>
              {seq.events.map((e) => (
                <p key={e.index}>
                  {e.start}s · {e.player} · {e.context} ·{" "}
                  {Math.round(e.rate * 100)}% fixture rate ·{" "}
                  {e.disrupted ? "Disrupted" : `+${e.points}`}{" "}
                  {citations([...new Set(e.source)])}
                </p>
              ))}
            </details>
          )}
        </section>
        <section>
          <h2>SICM-001 / Research</h2>
          <small>
            {delta
              ? "Earlier cutoff → current"
              : "No compatible prior comparison"}
          </small>
          {d.panels.map((p, i) => (
            <div key={p.team}>
              <h3>
                {p.team.toUpperCase()}　 CI {p.ci ?? "ABSTAIN · incomplete evidence"}
              </h3>
              <small>{p.version}</small>
              {p.results.map((r, j) => (
                <details key={r.dimension}>
                  <summary>
                    {r.dimension}
                    <b>
                      {delta ? `${delta[i][j].from ?? "—"} → ` : ""}
                      {r.score ?? "Unavailable"}
                    </b>
                  </summary>
                  {r.explanation} {citations(r.evidence)}
                </details>
              ))}
            </div>
          ))}
          {!d.panels.length && "Assessment unavailable"}
        </section>
      </div>
      <div className="ri-grid">
        <section>
          <h2>Matchup geometry</h2>
          <p>
            {match.support} shared opponent / situation cells ·{" "}
            {match.leader
              ? `Directional signal: ${match.leader}`
              : "No directional edge"}{" "}
            ·{" "}
            {match.stable
              ? "Stable across omissions"
              : "Sensitive or unsupported"}
          </p>
          <small>
            Equal cell weighting. No independent sample qualification. Rates in
            team order, defense then attack.
          </small>
          {match.cells.map((c) => (
            <p key={c.key}>
              {c.key}　
              {c.rates
                .map((r) => (r === null ? "—" : `${Math.round(r * 100)}%`))
                .join(" / ")}{" "}
              {citations([...new Set(c.ids)])}
            </p>
          ))}
          {d.geometry.map((c) => (
            <p key={c.metric}>
              {c.metric} · {c.change} · {c.beneficiary ?? "withheld"} ·{" "}
              {c.support} matched opportunities{" "}
              {citations(
                d.facts
                  .filter((f) => f.field.toLowerCase().includes("play"))
                  .map((f) => f.id),
              )}
            </p>
          ))}
          <details>
            <summary>Leave-one-out checks</summary>
            {match.checks.map((c) => (
              <p key={c.omit + c.value}>
                Without {c.omit} {c.value}: {c.leader ?? "withheld"} ·{" "}
                {c.support} cells
              </p>
            ))}
          </details>
          <h3>Disruption rate • selected exposures only</h3>
          {[...d.exposures]
            .filter((x) => !player || x.player === player)
            .sort((a, b) => b.events / b.n - a.events / a.n)
            .map((x) => (
              <p key={x.game + x.role}>
                {x.player} / {x.role} / {x.game}　{x.events}/{x.n}{" "}
                {citations([x.id])}
              </p>
            ))}
          <small>
            Different roles are not interchangeable. No season ranking.
          </small>
        </section>
        <section>
          <h2>Evidence desk</h2>
          <select
            aria-label="Player"
            value={player}
            onChange={(e) => patch({ player: e.target.value })}
          >
            <option value="">All players</option>
            {players.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <p>
            {d.facts.length} included · {d.excluded.length} excluded
          </p>
          <p>
            {["roster", "availability", "lineup", "injury", "substitution"]
              .map(
                (k) =>
                  `${k}: ${d.facts.filter((f) => f.category === k && (!player || player === f.player)).length || "unknown"}`,
              )
              .join(" · ")}
          </p>
          <details id="records">
            <summary>Source records and revisions</summary>
            {d.facts.map((f, i) =>
              !player || f.player === player ? (
                <details id={"fact-" + f.id} key={f.id}>
                  <summary>
                    [{i + 1}] {f.team} {f.player} · {f.field} · {f.quality}
                  </summary>
                  <pre>{JSON.stringify(f, null, 2)}</pre>
                </details>
              ) : null,
            )}
            {d.excluded.map((x) => (
              <p key={x.id}>
                {x.reason} · {x.id}
              </p>
            ))}
          </details>
          <h3>Research conversation</h3>
          <small>
            Evidence lookup · Ask about pressure, geometry or a player ID.
          </small>
          {state.questions.map((q, i) => (
            <div key={i}>
              <h4>{q}</h4>
              {answer(q)}
            </div>
          ))}
          <form
            className="ri-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim()) {
                patch({ questions: [...state.questions, question] });
                ask("");
              }
            }}
          >
            <input
              aria-label="Question"
              maxLength={240}
              value={question}
              onChange={(e) => ask(e.target.value)}
              placeholder="What explains pressure?"
            />
            <button>Ask</button>
          </form>
          <h3>Prediction & accuracy</h3>
          <p>
            Abstain · No authorized model. No eligible graded forecast or
            independent benchmark.
          </p>
          <details>
            <summary>Snapshot / policy / dossier hash</summary>
            {d.dossierId && <p>{d.matchingPolicy} · NFL dossier {d.dossierId}</p>}
            {d.id} · {d.policy} · {d.digest}
          </details>
        </section>
      </div>
    </>
  );
}
