import type { paperEconomics } from "../../../../../portal-os/sports-economics";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import type {
  PaperCommand,
  PaperState,
} from "../../../../../icvs/sports-paper";
import type { sportsLab } from "../../../../../portal-os/sports-lab";
import { PaperDesk } from "./PaperDesk";
import { SportsLab } from "./SportsLab";
import { layers, packages, engines, wp } from "./program";
import "./platform.css";

type Packet = {
  economics: ReturnType<typeof paperEconomics>;
  state: PaperState;
  lab: ReturnType<typeof sportsLab>;
  run: string;
  revision: number;
  policy: string;
  events: { revision: number; at: number; command: PaperCommand }[];
};

function Programme() {
  return (
    <section className="max-program">
      <h2>BEEMAX · Execution board</h2>
      <p>
        MAX/ · openportalmax/max-portal1 ·
        coderabbit/max-sports-platform-buildout/90cd0db6 · base 1a664f5 · task
        90cd0db6
      </p>
      <p>
        NO-GO for release · Partial local implementation. No deployment or
        launch approval recorded. Qualification requires test evidence at the
        release revision.
      </p>
      <ol>
        {layers.map((name, i) => (
          <li key={name}>
            {name}
            <small>
              {packages
                .flatMap(([layer], n) => (layer === i + 1 ? [wp(n + 1)] : []))
                .join(" · ")}
            </small>
          </li>
        ))}
      </ol>
      <p>
        Branch qualification snapshot · 32 local checks passed across six test
        files: sports lab, accuracy service, sports MVP, paper reducer, paper
        API and migration rollback. Browser, scale, recovery and external
        provider qualification outstanding.
      </p>
      <h3>MAX-VIRTUAL / MAX-REALITY</h3>
      <p>
        Expand a work package for dependencies, implementation evidence and
        remaining gates.
      </p>
      {packages.map(([layer, title, owner, deps, evidence, test, gap], i) => (
        <details key={title}>
          <summary>
            {wp(i + 1)} · {title} — {owner}
          </summary>
          <p>
            Layer {layer} · Requires{" "}
            {deps === "–"
              ? "no predecessors"
              : deps
                  .split(" ")
                  .map((n) => wp(Number(n)))
                  .join(", ")}
          </p>
          <p>
            Local evidence: {evidence}. Acceptance: {test}.
          </p>
          <p>BLOCKED for release: {gap}.</p>
        </details>
      ))}
      <h3>Engine registry</h3>
      <p>
        Local paper interfaces use GET / POST /api/sports/paper. Each engine
        inherits its package owner, dependencies and qualification gate.
        Commands validate, replay and append before acknowledgement.
      </p>
      {engines.map(([name, n, contract, failure]) => (
        <details key={name}>
          <summary>
            {wp(n)} · MAX {name}
          </summary>
          <p>
            {packages[n - 1][2]} · {contract} · {failure}
          </p>
        </details>
      ))}
    </section>
  );
}

export default function Platform() {
  const [params] = useSearchParams();
  const run = params.get("run") ?? "default";
  return <Rehearsal key={run} run={run} />;
}
function Rehearsal({ run }: { run: string }) {
  const [params, set] = useSearchParams();
  const [data, store] = useState<Packet>();
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  const [reload, refresh] = useState(0);
  const url = "/api/sports/paper?run=" + encodeURIComponent(run);
  useEffect(() => {
    const controller = new AbortController();
    store(undefined);
    report("");
    wait(false);
    api<Packet>(url, { signal: controller.signal })
      .then((x) => {
        if (!controller.signal.aborted) store(x);
      })
      .catch((e) => {
        if (!controller.signal.aborted) report(e.message);
      });
    return () => controller.abort();
  }, [url, reload]);
  async function submit(command: PaperCommand) {
    if (!data || busy) return;
    wait(true);
    report("");
    try {
      store(
        await api<Packet>(url, {
          method: "POST",
          body: JSON.stringify({
            revision: data.revision,
            requestId: crypto.randomUUID(),
            command,
          }),
        }),
      );
    } catch (e) {
      report(e instanceof Error ? e.message : "Reload to verify the run.");
    } finally {
      wait(false);
    }
  }
  const view = params.get("view") ?? "centre";
  return (
    <section className="max-platform">
      <header>
        <small>PORTAL-OS1 / MAX-SPORTS · PRIVATE</small>
        <h1>Sports command centre</h1>
        <p>Synthetic fixtures · Paper units only · Real money disabled</p>
        <nav>
          {[
            ["centre", "Programme"],
            ["wall", "Sports bar & replay"],
            ["exchange", "P2P exchange"],
            ["history", "Evidence"],
          ].map(([v, label]) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => set({ run, view: v })}
            >
              {label}
            </button>
          ))}
          <Link to="/portal/domains/max-sports/suite/operations">
            Feed operations
          </Link>
        </nav>
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="max-toolbar">
        <span>
          Run {run} · {data?.revision ?? "–"}/128
        </span>
        <button disabled={busy} onClick={() => refresh((n) => n + 1)}>
          Reload
        </button>
        <button
          disabled={busy}
          onClick={() => set({ run: crypto.randomUUID(), view })}
        >
          New rehearsal
        </button>
      </div>
      {!data && !error && <p role="status">Reconstructing paper records…</p>}
      {data && data.run === run && (
        <>
          {view === "wall" && <SportsLab lab={data.lab} />}
          {view === "exchange" && (
            <PaperDesk
              key={run}
              state={data.state}
              submit={submit}
              busy={busy}
            />
          )}
          {view === "history" && (
            <section>
              <h2>{data.policy}</h2>
              <p>Commands in execution order · UTC</p>
              {data.events.map((e) => (
                <details key={e.revision}>
                  <summary>
                    #{e.revision} · {e.command.type} ·{" "}
                    {new Date(e.at).toISOString()}
                  </summary>
                  <pre>{JSON.stringify(e.command, null, 2)}</pre>
                </details>
              ))}
            </section>
          )}
          {view === "centre" && (
            <div className="max-metrics">
              {[
                ["Synthetic games", data.lab.games.length],
                [
                  "Brier · synthetic",
                  data.lab.calibration.meanBrier.toFixed(4),
                ],
                ["Stakes Vectors", data.state.orders.length],
                ["Positions", data.state.positions.length],
                ["Journal", data.state.reconciled ? "Balanced" : "Mismatch"],
                ["Fees · paper", data.state.fees],
                ["Subscriptions · paper", data.state.subscriptions],
                ["Live health", "Unverified"],
              ].map(([name, value]) => (
                <article key={name}>
                  {name}
                  <strong>{value}</strong>
                </article>
              ))}
            </div>
          )}
        </>
      )}
      {view === "centre" && data && data.run === run && (
        <section className="max-program">
          <h2>MAX-COMMERCE · Paper economics</h2>
          <p>
            Matched units {data.economics.matched} · Fill rate{" "}
            {data.economics.fillRate === null
              ? "—"
              : (100 * data.economics.fillRate).toFixed(1) + "%"}{" "}
            · Revenue {data.economics.revenue} points (subject to reversals)
          </p>
          <p>
            Gross profit {data.economics.gross ?? "—"} · Gross margin{" "}
            {data.economics.grossMargin === null
              ? "—"
              : (100 * data.economics.grossMargin).toFixed(1) + "%"}{" "}
            · Net contribution {data.economics.contribution ?? "—"}
          </p>
          <form
            key={run}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              submit({
                type: "costs",
                perFill: Number(f.get("fill")),
                overhead: Number(f.get("fixed")),
              });
            }}
          >
            <label>
              Cost per match including reversals{" "}
              <input
                required
                type="number"
                name="fill"
                min="0"
                max="10000"
                defaultValue={data.state.costs?.perFill}
              />
            </label>
            <label>
              {" "}
              Run overhead{" "}
              <input
                required
                type="number"
                name="fixed"
                min="0"
                max="1000000"
                defaultValue={data.state.costs?.overhead}
              />
            </label>
            <button disabled={busy}>Apply paper costs</button>
          </form>
          <p>
            Licensing, enterprise APIs and operator services unpriced. No real
            revenue.
          </p>
        </section>
      )}
      {view === "centre" && <Programme />}
    </section>
  );
}
