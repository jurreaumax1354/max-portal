import { lazy, Suspense, useEffect, useState } from "react";
import type { dossier } from "../../../../../services/sports-data/twins/quarterback";
import {
  initial,
  limits,
  simulate,
  valid,
  type Play,
} from "../../../../../services/sports-data/twins/gridiron";
import { useTabDraft } from "../../hooks/useTabDraft";
import { api } from "../../api/client";
const Scene = lazy(() => import("./GridironScene"));
const fmt = (n: number) => n.toFixed(3);
type Evidence = ReturnType<typeof dossier>;
export function QuarterbackLab({ actor }: { actor: string }) {
  const [data, setData] = useState<Evidence>();
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  async function open() {
    setLoading(true);
    try {
      setData(
        await api<Evidence>("/api/max-sim/quarterback", { cache: "no-store" }),
      );
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }
  return (
    <section className="panel">
      <h2>Gridiron • Private qualification lab</h2>
      {data ? (
        <Workspace actor={actor} data={data} />
      ) : (
        <button disabled={loading} onClick={open}>
          {loading ? "Opening…" : "Open quarterback lab"}
        </button>
      )}
      {error && (
        <p role="alert">
          Evidence unavailable. Verify Governor access and retry.
        </p>
      )}
    </section>
  );
}
function Workspace({ actor, data: d }: { actor: string; data: Evidence }) {
  const [play, save, failed] = useTabDraft(
    "staff:" + actor,
    "gridiron-v1",
    initial,
    valid,
  );
  const [draft, edit] = useState(play);
  const [previous, pin] = useState<Play>();
  const [tick, seek] = useState(0);
  const [playing, run] = useState(false);
  const rates = {
    completion: d.completion.p,
    rush: d.rush.p,
    version: d.version,
    dataset: d.dataset,
  };
  const numeric = simulate(play, rates);
  const drill = simulate(play);
  const last = drill.frames.length - 1;
  const at = Math.min(tick, last);
  const frame = drill.frames[at];
  useEffect(() => {
    if (!playing) return;
    if (tick >= last) {
      run(false);
      return;
    }
    const timer = setTimeout(() => seek((t) => t + 1), 600);
    return () => clearTimeout(timer);
  }, [playing, tick, last]);
  function reset() {
    run(false);
    seek(0);
  }
  function summary(r: typeof drill) {
    return (
      "Seed " +
      r.play.seed +
      " · " +
      r.action +
      " / " +
      r.outcome +
      " · " +
      r.yards.toFixed(1) +
      " yd · P(rush) " +
      fmt(r.rush) +
      " · P(complete | pass) " +
      fmt(r.completion)
    );
  }
  return (
    <>
      <h3>
        {d.name} • {d.team} {d.position} / {d.version}
      </h3>
      <p>
        Development only · Qualification NO-GO · {d.dataset} · Regular season
      </p>
      <details>
        <summary>Observed NFL evidence & calibration</summary>
        <p>
          <a href={d.reference}>Season totals</a> · 2022 fit → 2023 validation ·{" "}
          <a href={d.peerSource}>Josh Allen 2022 baseline</a>
        </p>
        {[d.fit, d.check].map((g, i) => (
          <p key={i}>
            {2022 + i} · {g.games} games · {g.complete}/{g.attempts} passing,{" "}
            {g.passYards} yd, {g.interceptions} INT · {g.rushes} rushes,{" "}
            {g.rushYards} yd
          </p>
        ))}
        {[d.completion, d.rush].map((r) => (
          <div key={r.definition}>
            <strong>{r.definition}</strong>
            <p>
              {r.provenance} · n={r.sample} · {fmt(r.p)} (game jackknife SE{" "}
              {fmt(r.jackknifeSE)}) · observed 2023 {fmt(r.validation.observed)}
            </p>
            <p>
              Brier / log loss: model {fmt(r.validation.brier)} /{" "}
              {fmt(r.validation.logLoss)} · peer {fmt(r.peer.brier)} /{" "}
              {fmt(r.peer.logLoss)}
            </p>
          </div>
        ))}
        <p>
          Passing yards per game · MAE {fmt(d.yards.mae)} · RMSE{" "}
          {fmt(d.yards.rmse)} · bias {fmt(d.yards.bias)} · training range
          coverage {fmt(d.yards.coverage)}
        </p>
        <details>
          <summary>Game records</summary>
          {d.games.map((g) => (
            <p key={g.game}>
              <a href={g.source}>{g.date}</a> {g.opponent} · {g.complete}/
              {g.attempts} for {g.passYards} · {g.rushes} for {g.rushYards}
            </p>
          ))}
        </details>
      </details>
      <h3>Design a two-on-two drill</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid(draft)) {
            reset();
            save(draft);
            run(true);
          }
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))",
            gap: 12,
          }}
        >
          {(Object.keys(limits) as (keyof Play)[]).map((k) => (
            <label key={k}>
              {k === "offset" ? "QB lateral" : k === "depth" ? "Route yd" : k}
              {k === "blitz" || k === "spread" ? (
                <select
                  value={draft[k]}
                  onChange={(e) =>
                    edit({ ...draft, [k]: Number(e.target.value) })
                  }
                >
                  {(k === "blitz"
                    ? ["Zone", "Blitz"]
                    : ["Tight", "Spread"]
                  ).map((v, i) => (
                    <option key={v} value={i}>
                      {v}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  style={{ width: "100%" }}
                  required
                  type="number"
                  min={limits[k][0]}
                  max={limits[k][1]}
                  value={Number.isNaN(draft[k]) ? "" : draft[k]}
                  onChange={(e) =>
                    edit({ ...draft, [k]: e.target.valueAsNumber })
                  }
                />
              )}
            </label>
          ))}
        </div>
        <button className="primary">Run & save in tab</button>
      </form>
      {failed && <p role="alert">Tab storage unavailable</p>}
      <p>Simulated • aggregate proxy + synthetic context: {summary(numeric)}</p>
      <button onClick={() => pin(play)}>Pin current run</button>
      {previous && <p>Pinned • {summary(simulate(previous, rates))}</p>}
      <p>
        Rush share includes designed runs and kneels. Pressure, formations,
        movement and yardage are synthetic. No tracking, read progression,
        availability, postseason or independent test evidence.
      </p>
      <h3>MAX-VIRTUAL / Synthetic drill</h3>
      <p>
        Generic QB (gold) · Receiver (cyan) · Defense (red) · Drag to orbit,
        scroll to zoom, right drag to pan.
      </p>
      <Suspense fallback={<p>Preparing field…</p>}>
        <Scene frame={frame} start={play.yard} />
      </Suspense>
      <button disabled={at === last} onClick={() => run(!playing)}>
        {playing ? "Pause" : "Play"}
      </button>
      <button onClick={reset}>Reset</button>
      <button
        onClick={() => {
          seek(0);
          run(true);
        }}
      >
        Replay
      </button>
      <input
        aria-label="Frame"
        type="range"
        min={0}
        max={last}
        value={at}
        onChange={(e) => {
          run(false);
          seek(Number(e.target.value));
        }}
      />
      <p>
        {drill.frames
          .slice(0, at + 1)
          .map((f) => f.event)
          .join(" → ")}{" "}
        · Ball at {frame.ball[0].toFixed(1)}
      </p>
      {at === last && <p>{summary(drill)}</p>}
      <p>
        Gridiron v{drill.algorithm} · MAX-CORE replay{" "}
        {numeric.verified && drill.verified ? "matched" : "FAILED"}
      </p>
    </>
  );
}
