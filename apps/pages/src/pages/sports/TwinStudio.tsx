import Room from "./broadcast/Room";
import { useEffect, useState, type ComponentProps, useRef } from "react";
import { createRoot } from "react-dom/client";
import Broadcast from "./broadcast/Monitor";
import ResearchDesk from "./ResearchDesk";
import { draw } from "./twinProjection";
import {
  catalog,
  type Twin,
} from "../../../../../services/sports-data/twins/model";
import {
  history,
  qualify,
  restrict,
} from "../../../../../services/sports-data/twins/research";
import {
  walk,
  candidate,
} from "../../../../../services/sports-data/twins/validation";
import { blocks } from "../../../../../services/sports-data/twins/blocks";
import { fingerprint } from "../../../../../services/sports-data/nfl-comparison";
import type { Source } from "../../../../../services/sports-data/studio/workspace";
import "./twin-studio.css";
type Desk = ComponentProps<typeof ResearchDesk>;
async function get(path: string) {
  const res = await fetch(path, { redirect: "error" });
  if (!res.ok) throw Error(`Unavailable · HTTP ${res.status}`);
  return res.json();
}
export async function portalLayer(id: string, seed: number) {
  const prefix = `/api/sports/digital-twins/${id}/`,
    meta = await get(`${prefix}monitor?seed=${seed}`);
  if (
    meta.owner !== "MAX-SPORTS" ||
    meta.version !== "portal-monitor-v1" ||
    meta.identity.id !== id ||
    meta.health !== "READY" ||
    !meta.url.startsWith(`${prefix}view?seed=${seed}&grant=`) ||
    meta.expires <= Date.now()
  )
    throw Error("Invalid monitor reference");
  const t: Twin = await get(meta.url),
    { digest, ...body } = t;
  if (
    !t.states.length ||
    digest !== meta.digest ||
    (await fingerprint(body)) !== digest ||
    t.identity.id !== id ||
    t.provenance !== meta.provenance ||
    t.clock !== meta.clock ||
    meta.expires <= Date.now()
  )
    throw Error("State mismatch");
  return { t, expires: meta.expires, controls: meta.playback as string[] };
}
function Viewer({ t, controls }: { t: Twin; controls: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [ms, seek] = useState(0),
    [playing, play] = useState(false),
    [camera, setCamera] = useState("Broadcast"),
    [error, fail] = useState(false);
  const last = (t.states.length - 1) * 4000,
    current = t.states[Math.floor(ms / 4000)];
  const [selected, inspect] = useState(
    (t.focus?.team ?? t.identity.entity) === t.teams[1] ? t.arena.slots : 0,
  );
  useEffect(() => {
    if (!playing) return;
    let prev = performance.now(),
      frame = 0;
    function tick(now: number) {
      const step = Math.max(0, now - prev);
      prev = now;
      seek((v) => Math.min(last, v + step));
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, last]);
  useEffect(() => {
    if (ms >= last) play(false);
    try {
      const ctx = canvas.current?.getContext("2d");
      if (!ctx) throw Error();
      draw(ctx, t, ms, camera, selected);
    } catch {
      fail(true);
      play(false);
    }
  }, [ms, camera, t, selected, last]);
  if (error)
    return (
      <p role="alert">
        Rendering unavailable · 2D canvas context required for 3D projection.
      </p>
    );
  return (
    <>
      <div className="tvgrid">
        <article>
          <div className="tvbar">
            <b>
              {t.identity.sport} / {t.identity.label}
            </b>
            <span className="tvstatus">
              ● {playing ? "PLAYING" : "READY"} · {t.clock}
            </span>
          </div>
          <canvas
            width="1280"
            height="650"
            ref={canvas}
            aria-label={`${t.identity.sport} 3D formation · ${camera}`}
          />
          <div className="tvbar">
            <button
              disabled={!last}
              onClick={() => {
                if (ms === last) seek(0);
                play(!playing);
              }}
            >
              {playing ? "Pause" : "Play"}
            </button>
            <input
              aria-label="Playback time"
              type="range"
              min={0}
              max={last}
              value={ms}
              onChange={(e) => {
                play(false);
                seek(+e.target.value);
              }}
            />
            <output>{(ms / 1000).toFixed(1)} s</output>
            <select
              aria-label="Camera"
              value={camera}
              onChange={(e) => setCamera(e.target.value)}
            >
              {t.cameras
                .filter((c) => controls.includes(c))
                .map((c) => (
                  <option key={c}>{c}</option>
                ))}
            </select>
          </div>
        </article>
        <article>
          <small>
            STATE {current.revision} / {t.states.length}
          </small>
          <h2>
            {current.action} · {current.points.join(" : ")}
          </h2>
          {t.teams.map((team, i) => (
            <p key={team}>
              <span style={{ color: i ? "#ff8466" : "#6ab5ff" }}>● </span>
              {team}
            </p>
          ))}
          {t.focus && (
            <p>
              {t.focus.name} · {t.focus.status} · team focus only
            </p>
          )}
          <hr />
          <label>
            Inspect formation slot
            <select
              aria-label="Inspect formation slot"
              value={selected}
              onChange={(e) => inspect(+e.target.value)}
            >
              {current.formation.slots.map((p, i) => (
                <option key={i} value={i}>
                  {t.teams[p.side]} · {p.number}
                </option>
              ))}
            </select>
          </label>
          <p>Synthetic possession · {current.possession}</p>
          <p>
            {current.event} <br />
            {current.at}
          </p>
          <p>
            Media alignment ·{" "}
            {current.frame === null
              ? "Unavailable"
              : current.frame + " s (mock)"}
          </p>
          <small>FICTIONAL MOTION · NO TRACKING</small>
        </article>
      </div>
      <details>
        <summary>
          Provenance · {t.classification} · {t.version}
        </summary>
        <p>
          {t.identity.id} · {t.cutoff} · {t.lifecycle}
        </p>
        <p>Source / simulation: {t.provenance}</p>
        <p>State: {t.digest}</p>
        {current.refs.map((r) => (
          <p key={r}>Packet: {r}</p>
        ))}
        <p>
          {t.positions}. Slot numbers denote formation roles, not identified
          players. Period scores are separate from the movement illustration.
        </p>
      </details>
    </>
  );
}
function Monitor({ s }: { s: Source }) {
  const items = catalog(s),
    [id, pick] = useState(items[0].id),
    [seed, setSeed] = useState(42),
    [refresh, renew] = useState(0),
    [layer, set] = useState<Awaited<ReturnType<typeof portalLayer>>>(),
    [msg, message] = useState("");
  useEffect(() => {
    let active = true,
      timer = 0;
    set(undefined);
    message("Checking access…");
    portalLayer(id, seed)
      .then((l) => {
        if (!active) return;
        set(l);
        timer = window.setTimeout(() => {
          set(undefined);
          message("Expired · renew access");
        }, l.expires - Date.now());
      })
      .catch((e) => {
        if (active) message(e.message);
      });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, seed, refresh]);
  return (
    <>
      <div className="tvbar">
        <label>
          Twin{" "}
          <select
            aria-label="Twin"
            value={id}
            onChange={(e) => pick(e.target.value)}
          >
            {items.map((x) => (
              <option key={x.id} value={x.id}>
                {x.kind} · {x.label}
              </option>
            ))}
          </select>
        </label>
        {items.find((x) => x.id === id)?.kind !== "historical" && (
          <label>
            Block scenario{" "}
            <select
              aria-label="Block scenario"
              value={seed}
              onChange={(e) => setSeed(+e.target.value)}
            >
              <option value={42}>Baseline · 42</option>
              <option value={73}>Alternative · 73</option>
            </select>
          </label>
        )}
        <button onClick={() => renew(refresh + 1)}>Renew access</button>
      </div>
      {layer ? (
        <Viewer key={layer.t.digest} {...layer} />
      ) : (
        <p role="status">{msg}</p>
      )}
      <p>
        Portal-OS1 local monitor harness · MAX-SPORTS owns state and rendering
        {layer &&
          ` · access until ${new Date(layer.expires).toLocaleTimeString()}`}
      </p>
    </>
  );
}
async function investigate(
  s: Source,
  from: string,
  rival: string,
  player: string,
) {
  const q = await qualify(s),
    window = await restrict(q.c, from, rival, player);
  return {
    q,
    window,
    series: await history(s),
    run: await blocks(s, 42, player),
    gate: await candidate(s, 42),
    audit: await walk(s),
  };
}
function Season({ s, launch }: { s: Source; launch: () => void }) {
  const dates = [...new Set(s.archive.packets.map((p) => p.ended))].sort(),
    [from, setFrom] = useState(dates[0]),
    [rival, omit] = useState(""),
    [player, exclude] = useState(""),
    [data, set] = useState<Awaited<ReturnType<typeof investigate>>>(),
    [msg, show] = useState(""),
    [team, select] = useState(0);
  const clubs = [s.game.home, s.game.away],
    key = "wp018:" + s.game.id;
  useEffect(() => {
    let active = true;
    set(undefined);
    investigate(s, from, rival, player)
      .then((d) => {
        if (active) set(d);
      })
      .catch((e) => {
        if (active) show(e.message);
      });
    return () => {
      active = false;
    };
  }, [s, from, rival, player]);
  const [saved, save] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "[]");
    } catch {
      return [];
    }
  });
  async function compare(text: string) {
    try {
      const r = JSON.parse(text),
        d = await investigate(s, r.from, r.rival, r.player);
      if (!data || d.window.g.id !== r.id) throw Error();
      show(
        "Saved → current support: " +
          d.window.g.metrics
            .map(
              (m, i) =>
                `${m.name} ${m.pooled.support} → ${data.window.g.metrics[i].pooled.support}`,
            )
            .join(" · "),
      );
    } catch {
      show("Unavailable or stale reference");
    }
  }
  return (
    <>
      <h2>
        {s.game.start.slice(0, 4)} · {clubs.map((t) => t.name).join(" / ")}
      </h2>
      <div className="tvbar">
        <button onClick={launch}>Launch monitor</button>
        <select
          aria-label="Team history"
          value={team}
          onChange={(e) => select(+e.target.value)}
        >
          {clubs.map((c, i) => (
            <option value={i} key={i}>
              {c.name}
            </option>
          ))}
        </select>
        <label>
          Since{" "}
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            {dates.map((d) => (
              <option key={d} value={d}>
                {d.slice(0, 10)}
              </option>
            ))}
          </select>
        </label>
        <select
          aria-label="Exclude rival"
          value={rival}
          onChange={(e) => omit(e.target.value)}
        >
          <option value="">All opponents</option>
          {[...new Set(s.archive.packets.map((p) => p.rival))].map((r) => (
            <option value={r} key={r}>
              Omit {r}
            </option>
          ))}
        </select>
        <select
          aria-label="Exclude unit"
          value={player}
          onChange={(e) => exclude(e.target.value)}
        >
          <option value="">All units</option>
          {clubs.flatMap((c) =>
            c.players.map((p) => (
              <option value={p.id} key={p.id}>
                Without {p.name}
              </option>
            )),
          )}
        </select>
      </div>
      <p role="status">{msg}</p>
      {data && (
        <>
          <article>
            <h3>Structural window · {data.window.status}</h3>
            <p>
              Common support · expand to inspect attack and exposure. Omissions
              remove whole prior games.
            </p>
            <details>
              <summary>
                Packet coverage and availability · {data.q.coverage.length}{" "}
                blocks
              </summary>
              <pre>
                {JSON.stringify(
                  {
                    coverage: data.q.coverage,
                    availability: data.q.intervals,
                    roster: data.q.roster ?? "No dated roster supplied",
                    omissions: data.window.policy.omitted,
                  },
                  null,
                  2,
                )}
              </pre>
            </details>
            {data.window.g.metrics.map((m) => (
              <details key={m.name}>
                <summary>
                  {m.name} · {m.pooled.support} matched · {m.pooled.advantage}
                </summary>
                <pre>
                  {JSON.stringify(
                    {
                      counts: m.pooled.counts,
                      clustered: m.clustered.gaps,
                      rows: m.rows,
                    },
                    null,
                    2,
                  )}
                </pre>
              </details>
            ))}
            <button
              onClick={() => {
                const list = [
                  ...new Set([
                    ...saved,
                    JSON.stringify({
                      from,
                      rival,
                      player,
                      id: data.window.g.id,
                    }),
                  ]),
                ];
                try {
                  localStorage.setItem(key, JSON.stringify(list));
                  save(list);
                } catch {
                  show("Storage unavailable");
                }
              }}
            >
              Save window
            </button>
            {saved.map((x, i) => (
              <button key={x} onClick={() => compare(x)}>
                Compare #{i + 1}
              </button>
            ))}
          </article>
          <article>
            <h3>Full history · {clubs[team].name}</h3>
            {data.series.map((x) => (
              <details key={x.cutoff}>
                <summary>
                  {x.cutoff.slice(0, 16)} · CI{" "}
                  {x.teams[team].assessment.ci ?? "unavailable"} ·{" "}
                  {x.teams[team].players
                    .map(
                      (p) =>
                        `${clubs[team].players.find((y) => y.id === p.player)?.name}: ${p.status}`,
                    )
                    .join(", ")}
                </summary>
                <pre>{JSON.stringify(x.teams[team], null, 2)}</pre>
              </details>
            ))}
          </article>
          <details>
            <summary>
              Player exclusion simulation ·{" "}
              {data.run.reason ?? "256 game blocks"} / full baseline ·{" "}
              {data.gate.action} / rolling evaluation
            </summary>
            <pre>
              {JSON.stringify(
                { run: data.run, candidate: data.gate, walk: data.audit },
                null,
                2,
              )}
            </pre>
          </details>
        </>
      )}
    </>
  );
}
function App() {
  const [desk, set] = useState<Desk>(),
    [tab, open] = useState(0),
    [start, cue] = useState<{offset:number; evidence:string}>(),
    [visited, visit] = useState(false),
    [league, pick] = useState(0),
    [message, show] = useState("");
  useEffect(() => {
    get("/catalog")
      .then(set)
      .catch(() => show("Local access required"));
  }, []);
  if (!desk)
    return (
      <main className="tv">
        <h1>MAX Sports / Spatial lab</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await fetch("/session", {
              method: "POST",
              body: String(new FormData(e.currentTarget).get("code")),
            });
            if (r.ok) set(await get("/catalog"));
            else show("Access denied");
          }}
        >
          <input
            name="code"
            type="password"
            placeholder="Local access code"
            aria-label="Local access code"
          />
          <button>Open workspace</button>
          <p>{message}</p>
        </form>
      </main>
    );
  const s = desk.sources[league];
  return (
    <>
      <main className="tv">
        <small>MAX / SPORTS &nbsp; + &nbsp; SYNTHETIC RESEARCH</small>
        <div className="tvbar">
          <h1>MAX Sports</h1>
          {["Digital twins", "Season explorer", "Research Desk", "Broadcast", "Intelligence"].map((x, i) => (
            <button aria-pressed={tab === i} key={x} onClick={() => {cue(undefined);if(i===4)visit(true);open(i)}}>
              {x}
            </button>
          ))}
          {tab !== 2 && (
            <select
              aria-label="League"
              value={league}
              onChange={(e) => {cue(undefined);pick(+e.target.value)}}
            >
              {desk.sources.map((x, i) => (
                <option key={i} value={i}>
                  {x.game.sport}
                </option>
              ))}
            </select>
          )}
        </div>
        {visited && (tab === 4 || tab === 3) && <div hidden={tab !== 4}><Room key={league} game={s.game} launch={(offset,evidence) => {cue({offset,evidence});open(3)}} /></div>}
        {tab === 3 ? <Broadcast key={league} source={s} load={portalLayer} start={start}/> : tab === 0 ? (
          <Monitor key={league} s={s} />
        ) : tab === 1 ? (
          <Season key={league} s={s} launch={() => open(0)} />
        ) : null}
      </main>
      {tab === 2 && <ResearchDesk {...desk} />}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
