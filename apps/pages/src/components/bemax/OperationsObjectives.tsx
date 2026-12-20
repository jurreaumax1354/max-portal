import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { interpretObjective } from "../../../../../portal-os/operations-objective";
import {
  foundationIntent,
  planObjective,
} from "../../../../../portal-os/foundation-plan";
import { inspectCandidates } from "../../../../../icvs/foundation/qualification";
import {
  fixtureCatalogue,
  fixtureReview,
  fixtureScope,
} from "../../../../../icvs/foundation/fixtures";
import { api } from "../../api/client";
import { getProject } from "../../api/projects";
import {
  compareLocally,
  operationJournal,
  validateComparison,
  type Operation,
} from "../../bemax/routing/operations-journal";
import { useApi } from "../../hooks/useApi";
import { useGovernor } from "../../layouts/GovernorLayout";
import { ProjectStepEvidence } from "../ProjectStepEvidence";

export function useOperations(actor: string, enabled: boolean) {
  const journal = useMemo(
    () => (enabled && actor ? operationJournal(actor) : null),
    [actor, enabled],
  );
  const [rows, setRows] = useState<Operation[]>([]);
  const [selected, select] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  useEffect(() => {
    let active = true;
    journal
      ?.read()
      .then((value) => {
        if (active) setRows(value);
      })
      .catch(() => {
        if (active)
          setMessage("Saved objectives are unavailable in this browser.");
      });
    return () => {
      active = false;
    };
  }, [journal]);
  async function change(
    update: (rows: Operation[]) => Operation[] | Promise<Operation[]>,
  ) {
    if (!journal || inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      setRows(await journal.change(update));
      return true;
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to save the objective.",
      );
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function accept(
    request: NonNullable<
      | ReturnType<typeof interpretObjective>
      | ReturnType<typeof foundationIntent>
    >,
  ) {
    if (!journal) return "Governor access is required for work objectives.";
    if (request.type === "resume") {
      try {
        const saved = await journal.read();
        setRows(saved);
        select(saved[0]?.id ?? "");
        return saved.length
          ? "I reopened your saved objectives. Review the current state below."
          : "There are no saved objectives in this browser.";
      } catch {
        return "Saved objectives are unavailable in this browser.";
      }
    }
    const id = crypto.randomUUID();
    const draft = planObjective(id, request.objective);
    const ok = await change((list) => {
      if (list.length >= 12)
        throw Error(
          "This browser holds 12 objectives. Remove an objective before adding another.",
        );
      const indicated = rows.find((row) => row.id === selected) ?? rows[0];
      const parent = list.find((row) => row.id === indicated?.id);
      if (request.redirect && !parent)
        throw Error("Select a saved objective before changing direction.");
      return [
        {
          ...request.objective,
          id,
          ...(draft.plan ? { plan: draft.plan } : {}),
          ...(request.redirect && parent ? { supersedes: parent.id } : {}),
        },
        ...list,
      ];
    });
    if (!ok) return "I could not save that objective. No new work was queued.";
    select(id);
    return draft.question
      ? "I saved the objective. What specific question should the investigation answer? Start your follow-up with “Instead, investigate…” to keep the history."
      : "I saved the objective and drafted its work. Review the steps below. Nothing has been queued.";
  }
  return { rows, selected, select, message, busy, change, accept };
}

type Ops = ReturnType<typeof useOperations>;
export function OperationsObjectives({ ops }: { ops: Ops }) {
  const { actorId, role } = useGovernor();
  if (role !== "Governor" || (!ops.rows.length && !ops.message && !ops.busy))
    return null;
  const row = ops.rows.find((item) => item.id === ops.selected) ?? ops.rows[0];
  return (
    <section className="panel office" aria-label="Work objectives">
      <h3>Work objectives</h3>
      <p>
        Drafts and synthetic comparisons are saved in this browser. Project
        state comes from Mission Control.
      </p>
      {ops.message && <p role="alert">{ops.message}</p>}
      {row && (
        <>
          <label>
            Saved objective{" "}
            <select
              value={row.id}
              disabled={ops.busy}
              onChange={(e) => ops.select(e.target.value)}
            >
              {ops.rows.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.goal}
                </option>
              ))}
            </select>
          </label>
          <ObjectiveDetail
            key={row.id}
            row={row}
            ops={ops}
            actor={actorId}
            role={role}
          />
        </>
      )}
    </section>
  );
}

async function inspect(signal: AbortSignal) {
  return api<{
    items: Array<{ id: string; status: string }>;
    hasMore: boolean;
  }>("/api/registry/icvs?limit=25", { signal });
}

function ObjectiveDetail({
  row,
  ops,
  actor,
  role,
}: {
  row: Operation;
  ops: Ops;
  actor: string;
  role: string;
}) {
  const draft = row.plan
    ? { plan: row.plan, question: undefined }
    : planObjective(row.id, row);
  const units = useApi(inspect, 30000);
  const catalogue = draft.plan && fixtureCatalogue(draft.plan);
  function compare() {
    void ops.change((rows) =>
      rows.map((item) =>
        item.id === row.id
          ? { ...item, comparison: compareLocally(role) }
          : item,
      ),
    );
  }
  return (
    <>
      <p>
        <strong>{row.goal}</strong> · {row.kind}
      </p>
      {row.supersedes && (
        <p>
          New direction from{" "}
          {ops.rows.find((item) => item.id === row.supersedes)?.goal ??
            row.supersedes}
          . Earlier work keeps its own state.
        </p>
      )}
      <p>Proposed work · no assignment or execution.</p>
      {draft.question && <p>{draft.question}</p>}
      {draft.plan && catalogue && (
        <ol>
          {draft.plan.steps.map((step) => (
            <li key={step.id}>
              <strong>{step.description}</strong>
              {" · "}
              {step.needs.map((n) => n.capability).join(" + ")}
              {step.parents.length > 0 && (
                <span> · After {step.parents.join(", ")}</span>
              )}
              <details>
                <summary>Synthetic discovery · {step.id}</summary>
                <p>
                  Fixture candidates demonstrate local checks. They cannot be
                  assigned live work. Only a separate Governor decision can
                  advance an eligible candidate. Founder approval of live
                  mandates and bindings is outstanding.
                </p>
                {(() => {
                  const candidates = inspectCandidates(
                    catalogue,
                    draft.plan!,
                    step.id,
                    fixtureScope,
                    fixtureReview(draft.plan!),
                  );
                  return candidates.length ? (
                    <ul>
                      {candidates.map((c) => (
                        <li key={c.unit.id}>
                          <strong>
                            {c.unit.id} · {c.state}
                          </strong>
                          <p>{c.reason}. No execution approval.</p>
                          <dl>
                            <dt>Identity</dt>
                            <dd>
                              {c.unit.owner} · v{c.unit.version} ·{" "}
                              {c.unit.classification} · {c.unit.lifecycle}
                            </dd>
                            <dt>Capabilities</dt>
                            <dd>
                              {c.unit.capabilities.map((v) => v.id).join(", ")}
                            </dd>
                            <dt>Mandate</dt>
                            <dd>
                              {c.grant
                                ? c.grant.id +
                                  " · " +
                                  c.grant.issuer +
                                  " · " +
                                  c.grant.permissions.join(", ")
                                : "No matching grant established"}
                            </dd>
                            {c.evidence.map((e) => (
                              <div key={e.capability}>
                                <dt>Binding · {e.capability}</dt>
                                <dd>
                                  {e.binding?.provider} · {e.status}
                                </dd>
                                <dt>Readiness</dt>
                                <dd>
                                  {e.ready ? "Ready" : "Unavailable"} ·{" "}
                                  {e.observation
                                    ? e.observation.observer +
                                      " · ticks " +
                                      e.observation.checked +
                                      "–" +
                                      e.observation.expires
                                    : "No unique observation"}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No fixture binding covers this capability.</p>
                  );
                })()}
              </details>
            </li>
          ))}
        </ol>
      )}
      {units.loading ? (
        <p>Reading live registrations…</p>
      ) : units.error ? (
        <p role="status">Live ICV registry unavailable.</p>
      ) : (
        units.data && (
          <p>
            {units.data.items.length} live registrations in this page. Registry
            status does not prove executor readiness.
          </p>
        )
      )}
      <p>
        Live assignment, handoff and research are unavailable for this plan.
        Trusted bindings and a governed bridge are required.
      </p>
      {row.project && <TrackedProject id={row.project} actor={actor} />}
      <details>
        <summary>MAX-SIM · compare synthetic assumptions</summary>
        <p>
          Test the simulator with its built-in assumptions. This comparison
          supplies no evidence for the objective itself.
        </p>
        <button type="button" disabled={ops.busy} onClick={compare}>
          Run local comparison
        </button>
        {row.comparison &&
          (validateComparison(row.comparison) ? (
            <>
              <p>
                MAX-REALITY independently matched both counts · 1,000 paired
                trials · seed 17 · max-sim-what-if 1.0.0
              </p>
              <ul>
                {row.comparison.map((r) => (
                  <li key={r.mode}>
                    {r.mode}: A {r.a}, B {r.b} successes
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p role="alert">
              Saved simulation evidence did not pass MAX-REALITY verification.
            </p>
          ))}
        <Link to="/portal/domains/max-virtual/max-flow">
          Explore the MAX-VIRTUAL simulation view
        </Link>
      </details>
      <button
        type="button"
        disabled={ops.busy}
        onClick={() => {
          void ops.change((rows) => rows.filter((item) => item.id !== row.id));
        }}
      >
        Remove browser copy
      </button>
    </>
  );
}

function TrackedProject({ id, actor }: { id: string; actor: string }) {
  const read = useCallback(
    async (signal: AbortSignal) => {
      const project = await getProject(id, signal);
      if (project.id !== id || project.actor !== actor)
        throw Error("Project not available for this staff identity.");
      return project;
    },
    [actor, id],
  );
  const result = useApi(read, 15000);
  return (
    <>
      <Link
        to={`/portal/mission-control?project=${encodeURIComponent(id)}#projects`}
      >
        Review project in Mission Control
      </Link>
      {result.error ? (
        <p role="alert">
          {result.error}{" "}
          <button type="button" onClick={result.reload}>
            Retry project read
          </button>
        </p>
      ) : result.data ? (
        <>
          <p>
            {result.data.name} · {result.data.status}
          </p>
          {result.data.steps.map((step) => (
            <div key={step.id}>
              <p>
                {step.name} · {step.icvId} · {step.status}
                {step.failureCode && " · " + step.failureCode}
              </p>
              <ProjectStepEvidence
                step={step}
                correlationId={result.data?.correlationId}
              />
            </div>
          ))}
          <details>
            <summary>Recorded project handoffs</summary>
            {result.data.events
              .filter(
                (event) =>
                  event.eventType === "inputs_bound" &&
                  Array.isArray(event.details?.parents) &&
                  event.details.parents.length > 0,
              )
              .slice(-10)
              .map((event) => (
                <p key={event.id}>
                  Reviewed inputs bound to step {event.stepId} ·{" "}
                  {event.createdAt} · evidence event {event.id}
                </p>
              ))}
            {!result.data.events.some(
              (event) =>
                event.eventType === "inputs_bound" &&
                Array.isArray(event.details?.parents) &&
                event.details.parents.length > 0,
            ) && <p>No recorded input handoffs.</p>}
          </details>
        </>
      ) : (
        <p>Reading project activity…</p>
      )}
    </>
  );
}
