import { useEffect, useState, useRef } from "react";
import type { Source } from "../../../../../../services/sports-data/studio/workspace";
import {
  catalog,
  type Twin,
} from "../../../../../../services/sports-data/twins/model";
import { responsivePath } from "../../../../../../services/sports-data/qualification/investigation";
import { trajectory } from "../../../../../../services/sports-data/qualification/trajectory";
import { evidence } from "../../../../../../services/sports-data/qualification/evidence";
import { qualify } from "../../../../../../services/sports-data/twins/research";
import {
  lockPlan,
  unseal,
} from "../../../../../../services/sports-data/qualification/custody";
import {
  sensitivity,
  response,
} from "../../../../../../services/sports-data/qualification/protocol";
import { history as assessmentHistory } from "../../../../../../services/sports-data/twins/research";
import { angles, engine } from "./engine";
import "./broadcast.css";
type Layer = { t: Twin; expires: number; controls: string[] };
type Props = {
  source: Source;
  start?: {offset:number; evidence:string};
  load: (id: string, seed: number) => Promise<Layer>;
};
async function prepare(
  s: Source,
  seed: number,
  historical: boolean,
  load: Props["load"],
) {
  const id = catalog(s).find(
    (x) => x.kind === (historical ? "historical" : "simulation"),
  )?.id;
  if (!id) throw Error("No event sequence");
  const cut = (await qualify(s)).c;
  const response = await fetch(
    "/api/sports/monitor-health?game=" + encodeURIComponent(s.game.id),
    {
      headers: {
        "X-Monitor-Version": "governor-read-v2",
        "X-Monitor-Evidence": cut.digest,
      },
      redirect: "error",
    },
  );
  if (!response.ok) throw Error("No monitor authority");
  const meta = await response.json();
  if (
    meta.version !== "governor-read-v2" ||
    meta.owner !== "MAX-SPORTS" ||
    meta.game !== s.game.id ||
    meta.evidence !== cut.digest ||
    meta.scope !== "SYNTHETIC" ||
    meta.delivery !== "portal-monitor-v1" ||
    !(meta.authorizedUntil > Date.now()) ||
    meta.health !== "LOCAL_READY" ||
    meta.live !== false
  )
    throw Error("Unsupported monitor");
  const layer = await load(id, seed);
  if (cut.digest !== layer.t.evidence || layer.t.scope !== "SYNTHETIC")
    throw Error("Evidence mismatch");
  const path = historical
    ? null
    : await trajectory(s, seed, seed === 42 ? 5 : 3);
  if (
    path &&
    (path.config.baseline !== layer.t.provenance ||
      path.steps.length !== layer.t.states.length ||
      path.steps.some(
        (x, i) =>
          x.offset !== layer.t.states[i].offset ||
          !layer.t.states[i].refs.includes(x.ref),
      ))
  )
    throw Error("Scenario mismatch");
  return {
    ...layer,
    path,
    reply: path && seed === 42 ? await responsivePath(s, path) : null,
  };
}
type Ready = Awaited<ReturnType<typeof prepare>>;
function Field({ layer, offset }: { layer: Ready; offset: number }) {
  const [respond, switchPath] = useState(false);
  const { t } = layer,
    path = respond && layer.reply ? layer.reply : layer.path,
    ref = useRef<HTMLCanvasElement>(null),
    surface = useRef<ReturnType<typeof engine> | null>(null);
  const [ms, seek] = useState(offset),
    [playing, play] = useState(false),
    [speed, rate] = useState(1),
    [angle, cam] = useState(angles[0]),
    [focus, pick] = useState(0),
    [overlay, toggle] = useState(false),
    [error, fail] = useState(false),
    [attempt, retry] = useState(0),
    [health, report] = useState("Preparing"),
    [fps, measure] = useState(0);
  const draws = useRef({ start: 0, n: 0 });
  const last = t.states.at(-1)!.offset,
    i = Math.min(t.states.length - 1, Math.floor(ms / 4000)),
    state = t.states[i],
    step = path?.steps[i],
    slot = state.formation.slots[focus];
  useEffect(() => {
    const canvas = ref.current!;
    function lost(e: Event) {
      e.preventDefault();
      play(false);
      fail(true);
    }
    canvas.addEventListener("contextlost", lost);
    try {
      surface.current = engine(canvas, t, path);
      report(surface.current.mode);
    } catch {
      fail(true);
    }
    return () => {
      canvas.removeEventListener("contextlost", lost);
      surface.current?.dispose();
      surface.current = null;
    };
  }, [attempt, t, path]);
  useEffect(() => {
    try {
      if (!surface.current) return;
      surface.current.render(ms, angle, focus, overlay);
      const end = performance.now(),
        d = draws.current;
      if (playing) d.n++;
      if (playing && d.start && end - d.start >= 600) {
        measure(Math.round((1000 * d.n) / (end - d.start)));
        draws.current = { start: end, n: 0 };
      }
    } catch {
      fail(true);
      play(false);
    }
  }, [ms, focus, angle, overlay, attempt, path]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0,
      prev = performance.now();
    draws.current = { start: prev, n: 0 };
    function tick(time: number) {
      const dt = Math.max(0, time - prev);
      prev = time;
      seek((v) => Math.min(last, v + dt * speed));
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, last]);
  useEffect(() => {
    if (ms >= last) play(false);
  }, [ms, last]);
  return (
    <>
      <section className="arena">
        <canvas
          key={attempt}
          ref={ref}
          width={1152}
          height={624}
          aria-label="3D broadcast"
          data-camera={angle}
          data-mode={health}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect(),
              n = surface.current?.pick(
                (1152 * (e.clientX - r.left)) / r.width,
                (624 * (e.clientY - r.top)) / r.height,
              );
            if (n !== undefined && n >= 0) pick(n);
          }}
        />
        <div className="score19">
          <b>{t.teams[0]?.split("_").at(-1)}</b>{" "}
          {(step?.score ?? state.points).join("　:　")}{" "}
          <b>{t.teams[1]?.split("_").at(-1)}</b>　P{i + 1}
        </div>
        <div className="bug19">MAX / {t.identity.sport}　 SYNTHETIC</div>
        {error && (
          <div className="loss19" role="alert">
            Renderer unavailable{" "}
            <button
              onClick={() => {
                fail(false);
                retry(attempt + 1);
              }}
            >
              Recover
            </button>
          </div>
        )}
      </section>
      {layer.reply && (
        <div className="tvbar">
          <button aria-pressed={respond} onClick={() => switchPath(!respond)}>
            {respond ? "Restore paired periods" : "Run trailing-side response"}
          </button>
          <span>
            {respond ? "Counterfactual · reply-v1" : "Paired periods"} · Same
            clock, seed 42 · {step?.cluster}
          </span>
        </div>
      )}
      <div className="tvbar">
        <button
          disabled={error || !last}
          onClick={() => {
            if (ms >= last) seek(0);
            play(!playing);
          }}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <input
          type="range"
          aria-label="Broadcast timeline"
          min={0}
          max={last}
          value={ms}
          onChange={(e) => {
            play(false);
            seek(+e.target.value);
          }}
        />
        <output>{(ms / 1000).toFixed(1)}s</output>
        <select
          aria-label="Speed"
          value={speed}
          onChange={(e) => rate(+e.target.value)}
        >
          {[0.25, 0.5, 1, 2].map((x) => (
            <option key={x} value={x}>
              {x}×
            </option>
          ))}
        </select>
        <select
          aria-label="Perspective"
          value={angle}
          onChange={(e) => {
            ref.current?.animate([{ opacity: 0.48 }, { opacity: 1 }], {
              duration: 230,
            });
            cam(e.target.value);
          }}
        >
          {angles.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button aria-pressed={overlay} onClick={() => toggle(!overlay)}>
          Tactics
        </button>
      </div>
      <div className="tvbar">
        <select
          aria-label="Inspect athlete"
          value={focus}
          onChange={(e) => pick(+e.target.value)}
        >
          {state.formation.slots.map((p, j) => (
            <option key={j} value={j}>
              {t.teams[p.side]} · #{p.number}
            </option>
          ))}
        </select>
        <b>
          {slot.side ? "Away" : "Home"} slot {slot.number} ·{" "}
          {step?.action ?? state.action}
        </b>{" "}
        Possession illustration: {t.teams[step?.offense ?? 0]}{" "}
        <span>
          {error ? "Unavailable" : health} · {fps || "—"} fps
        </span>
      </div>
      <p>
        {t.classification} · {state.at} · {step?.event ?? state.event} ·
        Fictional choreography, no tracking.{" "}
        {overlay ? "Dashes: paths. Orange: illustrative coverage." : ""}
      </p>
      <details>
        <summary>Monitor provenance · {t.version}</summary>
        <p>
          Session view until {new Date(layer.expires).toISOString()} ·{" "}
          {t.identity.id}
        </p>
        <p>
          State {t.digest} · Evidence {t.evidence}
        </p>
        <p>
          {step?.ref ?? state.refs.join(" · ")} · {path?.digest ?? t.provenance}
        </p>
        <p>
          Reviewed mock media:{" "}
          {state.frame === null ? "Unavailable" : state.frame + " seconds"}
        </p>
      </details>
    </>
  );
}
const cases = "/api/sports/investigations";
type Saved = {
  version: string;
  name: string;
  game: string;
  digest: string;
  seed: number;
  player: string;
};
async function dossier(s: Source) {
  const plan = {
    registered: s.trials[0].trainingEnd,
    split: s.split,
    reviewer: "fixture-accuracy",
    benchmark: s.trials[0].model,
    minimum: 4,
    maximumBrier: 0.25,
  };
  const season = new Map<string, typeof s.trials>();
  for (const x of s.trials) {
    if (x.sport === s.game.sport && x.settled <= s.cutoff)
      season.set(x.game, [...(season.get(x.game) ?? []), x]);
  }
  const commitment = await lockPlan(
    plan,
    [...season.keys()],
    [],
    "fixture-custodian",
  );
  return {
    historical: await assessmentHistory(s),
    structural: await sensitivity(s, s.trials[1].start),
    reply: await response(s, 42),
    season: [...season.values()].sort((a, b) =>
      a[0].start.localeCompare(b[0].start),
    ),
    evidence: await evidence(s),
    evaluation: await unseal(s, commitment, commitment.lock),
    paths: await Promise.all([
      trajectory(s, 42),
      trajectory(s, 42, 3),
      trajectory(s, 73, 3),
    ]),
    exclusions: await Promise.all(
      [s.game.home, s.game.away].flatMap((team) =>
        team.players.map(async (player) => {
          const run = await trajectory(s, 42, 5, player.id);
          return {
            id: player.id,
            reason: run.reason,
            score: run.steps.at(-1)?.score,
            digest: run.digest,
          };
        }),
      ),
    ),
  };
}
export default function Broadcast({ source: s, load, start }: Props) {
  const [seed, choose] = useState(42),
    [history, replay] = useState(false),
    [layer, set] = useState<Ready>(),
    [msg, show] = useState(""),
    [version, refresh] = useState(0),
    [data, results] = useState<Awaited<ReturnType<typeof dossier>>>(),
    [saved, list] = useState<Saved[]>([]),
    [name, edit] = useState(""),
    [player, select] = useState(s.game.home.players[0].id),
    [filter, search] = useState(""),
    [selected, inspect] = useState(s.game.id),
    [team, club] = useState(""),
    [desk, explore] = useState(false);
  const excluded = data?.exclusions.find((x) => x.id === player);
  const players = [s.game.home, s.game.away].flatMap((t) => t.players),
    game = s.game.id;
  async function library() {
    const res = await fetch(cases);
    if (res.ok) list(await res.json());
    else show("Library unavailable");
  }
  useEffect(() => {
    void library();
    dossier(s)
      .then(results)
      .catch(() => show("Evidence unavailable"));
  }, [s]);
  useEffect(() => {
    let alive = true,
      timer = 0;
    set(undefined);
    show("Verifying monitor…");
    const unavailable = () => {
      if (alive) {
        set(undefined);
        show("Monitor unavailable or expired");
      }
    };
    prepare(s, seed, history, load)
      .then((v) => {
        if (alive) {
          if (start && (v.t.evidence !== start.evidence ||
              (!history && seed === 42 && !v.path?.steps.some(step => step.offset === start.offset)))) {
            show("Investigation evidence or period no longer matches. Reopen Intelligence.");
            return;
          }
          set(v);
          show("");
          timer = window.setTimeout(
            unavailable,
            Math.max(0, v.expires - Date.now()),
          );
        }
      })
      .catch(unavailable);
    const poll = setInterval(
      () =>
        fetch("/api/sports/session")
          .then((r) => {
            if (!r.ok && alive) {
              alive = false;
              window.location.reload();
            }
          })
          .catch(unavailable),
      5000,
    );
    return () => {
      alive = false;
      clearInterval(poll);
      clearTimeout(timer);
    };
  }, [s, seed, history, version, load, start]);
  return (
    <div className="cast19">
      <div className="tvbar">
        <button onClick={() => explore(!desk)}>
          {desk ? "Return to monitor" : "Investigate"}
        </button>
        <select
          aria-label="Broadcast source"
          value={history ? "history" : seed}
          onChange={(e) => {
            const v = e.target.value;
            replay(v === "history");
            if (v !== "history") choose(+v);
          }}
        >
          <option value="42">{game} · simulation 42</option>
          <option value="73">Switch at P3 · 73</option>
          <option value="history">
            {s.events[0]?.game} · historical replay
          </option>
        </select>
        <button onClick={() => refresh(version + 1)}>Refresh grant</button>
        <span>Local Governor viewer · Live unavailable</span>
      </div>
      {msg && <p role="status">{msg}</p>}
      {!desk && layer && <Field key={layer.t.digest} layer={layer} offset={!history && seed === 42 ? start?.offset ?? 0 : 0} />}
      {desk && data && (
        <article>
          <h2>
            {s.game.sport} {s.game.start.slice(0, 4)} · {game}
          </h2>
          <p>
            {s.game.home.name} / {s.game.away.name} · {s.cutoff}
          </p>
          <div className="tvbar">
            <select aria-label="Season">
              <option>{s.game.start.slice(0, 4)} · fixture season</option>
            </select>
            <select
              aria-label="Discovery team"
              value={team}
              onChange={(e) => {
                club(e.target.value);
                select(
                  (
                    [s.game.home, s.game.away].find(
                      (t) => t.id === e.target.value,
                    ) ?? s.game.home
                  ).players[0].id,
                );
              }}
            >
              <option value="">All teams</option>
              {[s.game.home, s.game.away].map((t) => (
                <option value={t.id} key={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Roster profile"
              value={player}
              onChange={(e) => select(e.target.value)}
            >
              {players
                .filter(
                  (p) =>
                    !team ||
                    [s.game.home, s.game.away].some(
                      (t) =>
                        t.id === team && t.players.some((x) => x.id === p.id),
                    ),
                )
                .map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name} · {p.position}
                  </option>
                ))}
            </select>
            <input
              type="search"
              aria-label="Find game"
              placeholder="Filter finals by ID or date"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <p>
            Selected: {selected} ·{" "}
            {selected === game
              ? "Current investigation"
              : "Benchmark only; no replay for this final"}
          </p>
          <button
            onClick={() => {
              replay(false);
              explore(false);
            }}
          >
            Launch matchup Twin · {game}
          </button>{" "}
          <button
            onClick={() => {
              replay(true);
              explore(false);
            }}
          >
            Replay source · {s.events[0]?.game}
          </button>
          <p>
            {players
              .find((p) => p.id === player)
              ?.bulletins.filter((x) => x.updated <= s.cutoff)
              .map((x) => x.updated + " " + x.status)
              .join(", ") || "No dated availability"}
          </p>
          <h3>Historical games · synthetic benchmark archive</h3>
          {data.season
            .filter(([g]) =>
              [g.game, g.start]
                .join(" ")
                .toLowerCase()
                .includes(filter.toLowerCase()),
            )
            .map(([game, ...rest]) => (
              <details
                key={game.game}
                open={selected === game.game}
                onToggle={(e) => {
                  if (e.currentTarget.open) inspect(game.game);
                  else if (selected === game.game) inspect(s.game.id);
                }}
              >
                <summary>
                  {game.start.slice(0, 10)} · {game.game} · {game.home} :{" "}
                  {game.away}
                </summary>
                <p>
                  {game.teams.join(" vs ")} · settled {game.settled} ·{" "}
                  {game.resultId}
                </p>
                {[game, ...rest].map((row) => (
                  <p key={row.forecastId}>
                    {row.model} ·{" "}
                    {row.p === null
                      ? "Abstain"
                      : "Archived research input " + row.p}{" "}
                    · as of {row.inputAsOf}
                  </p>
                ))}
              </details>
            ))}
          <h3>Common support · synthetic situations</h3>
          {data.evidence.metrics.map((m) => (
            <details key={m.name}>
              <summary>
                {m.name} · {m.support} matched · {m.advantage}
              </summary>
              <p>
                Opportunity counts: {m.opportunities.join(" / ")} ·{" "}
                {m.missing.length} missing
              </p>
              {m.exclusions.map((x) => (
                <p key={x.rival}>
                  Without {x.rival}: {x.effect} (first contrast) ·{" "}
                  {x.removed.length} packets omitted
                </p>
              ))}
            </details>
          ))}
          <h3>Scenario comparison</h3>
          <p>
            Remove all blocks involving the selected player (seed 42):{" "}
            {excluded?.score?.join(" : ") ?? excluded?.reason ?? "Unavailable"}.
            No replacement performance assumed.
          </p>
          {data.paths.map((x) => (
            <p key={x.digest}>
              Seed {x.config.seed} ·{" "}
              {x.config.swapAt === 5 ? "alternate" : "switch at P3"} · paired
              event score {x.steps.at(-1)?.score.join(" : ") ?? "Unavailable"} ·
              synthetic example
            </p>
          ))}
          <p>
            Forecast {data.evaluation.candidate.action} ·{" "}
            {data.evaluation.report.folds.length} synthetic benchmark folds · no
            model approval
          </p>
          {Object.entries({
            "SICM assessment history": data.historical,
            "Window sensitivity": data.structural,
            "Opponent response · seed 42": data.reply,
            "SICM changes": data.evidence.stability,
            "Matched opportunities and exclusions": data.evidence.metrics,
            "Trajectory references": data.paths,
            "Exclusion results": data.exclusions,
            "Evaluation and limitations": data.evaluation,
          }).map(([key, value]) => (
            <details key={key}>
              <summary>{key}</summary>
              <pre>{JSON.stringify(value, null, 2)}</pre>
            </details>
          ))}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch(cases, {
                method: "POST",
                body: JSON.stringify({
                  game,
                  name,
                  seed,
                  player,
                  digest: data.evidence.source,
                }),
              });
              show(res.ok ? "Saved to local D1" : "Duplicate, stale or denied");
              await library();
            }}
          >
            <input
              placeholder="Investigation name"
              aria-label="Investigation name"
              value={name}
              onChange={(e) => edit(e.target.value)}
              required
              maxLength={70}
            />
            <button disabled={history}>Save scenario</button>
          </form>
          {saved
            .filter((x) => x.game === game)
            .map((x) => (
              <button
                key={JSON.stringify(x)}
                onClick={() => {
                  if (x.version !== "case-v1") {
                    show(
                      "Reopen this research view in Intelligence to restore its selections.",
                    );
                    return;
                  }
                  if (
                    x.digest !== data.evidence.source ||
                    !players.some((p) => p.id === x.player)
                  ) {
                    show("Stale investigation");
                    return;
                  }
                  club("");
                  select(x.player);
                  choose(x.seed);
                  replay(false);
                  edit(x.name);
                  show("Reopened " + x.name);
                }}
              >
                Open {x.name} · {x.seed}
              </button>
            ))}
        </article>
      )}
    </div>
  );
}
