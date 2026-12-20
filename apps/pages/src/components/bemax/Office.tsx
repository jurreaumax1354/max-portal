import { getIcvs, getProvenance } from "./BemaxOperations";
import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import sports from "../../../../../registries/modules/max-sport.json";
import { getProducts } from "../../api/products";
import { api } from "../../api/client";
import { getApprovals } from "../../api/approvals";
import {
  readWork,
  stepState,
  yesterday,
  type OfficeIntent,
} from "../../bemax/routing/office";
import { useApi } from "../../hooks/useApi";
import { isString, useTabDraft } from "../../hooks/useTabDraft";
import { InvestigationPreview } from "../InvestigationPreview";
import { ProjectStepEvidence } from "../ProjectStepEvidence";
import { ProjectObjective } from "../ProjectObjective";
import { projectStepStatus } from "../project-status";
import { PortalRegistry } from "../../bemax/routing/registry";
import { useGovernor } from "../../layouts/GovernorLayout";

type Unit = {
  id: string;
  name: string;
  domain: string;
  role: string;
  status: string;
  description: string | null;
  supervisor: string | null;
  permissions: string[];
  memoryScopes: string[];
  toolAccess: string[];
};
function Registry() {
  const [cursor, setCursor] = useState("");
  const load = useCallback(
    async (signal: AbortSignal) => {
      const page = await api<{ items: Unit[]; nextCursor: string | null }>(
        "/api/registry/icvs?limit=25" +
          (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
        { signal },
      );
      if (
        !Array.isArray(page.items) ||
        page.items.some(
          (i) =>
            ![i.permissions, i.toolAccess, i.memoryScopes].every(Array.isArray),
        )
      )
        throw new Error("Invalid registry");
      return page;
    },
    [cursor],
  );
  const result = useApi(load, 30000);
  return (
    <div>
      <p>
        Registration only · match IDs to project steps for execution evidence.
      </p>
      {result.loading ? (
        "Reading registry…"
      ) : result.error || !result.data ? (
        <p>
          Registry unavailable.{" "}
          <button onClick={result.reload}>Retry registry</button>
        </p>
      ) : (
        <>
          {!result.data.items.length && "No registrations returned."}
          {result.data.items.map((i) => (
            <details key={i.id}>
              <summary>
                {i.name} · {i.domain} · {i.status}
              </summary>
              <p>
                {i.id} · {i.role} · {i.description || "Mandate not recorded"}
              </p>
              <p>
                Supervisor: {i.supervisor || "unknown"} · Permissions:{" "}
                {i.permissions.join(", ") || "none listed"}
              </p>
              <p>
                Tools: {i.toolAccess.join(", ") || "none listed"} · Memory:{" "}
                {i.memoryScopes.join(", ") || "none listed"}
              </p>
            </details>
          ))}
          {result.data.nextCursor && (
            <button onClick={() => setCursor(result.data!.nextCursor!)}>
              Next registrations
            </button>
          )}
          {cursor && (
            <button onClick={() => setCursor("")}>First registrations</button>
          )}
        </>
      )}
    </div>
  );
}

function RuntimeActivity({ blocked }: { blocked: boolean }) {
  const units = useApi(getIcvs, 15000);
  if (units.loading) return <p>Checking host runtime…</p>;
  if (units.error || !Array.isArray(units.data))
    return (
      <p>
        Host runtime unavailable.{" "}
        <button onClick={units.reload}>Retry runtime</button>
      </p>
    );
  const shown = units.data.filter(
    (unit) => !blocked || unit.state === "FAILED",
  );
  return (
    <>
      <strong>Host processes · not assignment receipts</strong>
      {shown.length ? (
        shown.map((unit) => (
          <p key={unit.id}>
            {unit.name} · {unit.id} · {unit.state}
          </p>
        ))
      ) : (
        <p>No matching host processes reported.</p>
      )}
    </>
  );
}

function History() {
  const history = useApi(getProvenance, 15000);
  if (history.loading) return <p>Checking host provenance…</p>;
  if (history.error || !Array.isArray(history.data))
    return (
      <p>
        Host provenance unavailable.{" "}
        <button onClick={history.reload}>Retry provenance</button>
      </p>
    );
  return (
    <>
      <strong>Recent host events · independent of project results</strong>
      {history.data.length ? (
        history.data
          .slice(-5)
          .reverse()
          .map((event) => (
            <p key={event.id}>
              {event.type} · {event.entityId} · {event.source} · {event.id}
            </p>
          ))
      ) : (
        <p>No host events reported.</p>
      )}
    </>
  );
}

function Decisions() {
  const result = useApi(getApprovals, 30000);
  return (
    <>
      <Link to="/approvals">Review Governor decisions</Link>
      {result.loading
        ? " · Checking…"
        : result.error || !Array.isArray(result.data)
          ? " · Queue unavailable"
          : result.data.length
            ? result.data.map((a) => (
                <p key={a.id}>
                  {a.project} · {a.action} · {a.status} · {a.risk} risk
                </p>
              ))
            : " · No requests returned"}
    </>
  );
}

function Work({
  actor,
  kind,
  focus,
  choose,
}: {
  actor: string;
  kind: OfficeIntent;
  focus?: string;
  choose?: (id: string) => void;
}) {
  const [cursor, setCursor] = useState<string | null>(null);
  const sportsOnly = ["sports", "assessment", "investigate"].includes(kind);
  const load = useCallback(
    (signal: AbortSignal) => readWork(actor, signal, focus, sportsOnly, cursor),
    [actor, focus, sportsOnly, cursor],
  );
  const result = useApi(load, 30000);
  const data = result.data;
  if (result.loading) return <p>Reading assignments…</p>;
  if (result.error || !data)
    return (
      <p role="alert">
        Project records unavailable.{" "}
        <button onClick={result.reload}>Retry projects</button>
      </p>
    );
  const projects = data.projects.filter((p) => {
    switch (kind) {
      case "blocked":
        return (
          ["failed", "paused", "blocked"].includes(p.status) ||
          p.steps.some((s) => !!s.failureCode || s.status === "failed")
        );
      case "decisions":
        return (
          p.status === "review" || p.steps.some((s) => s.status === "review")
        );
      case "yesterday":
        return p.events.some((e) => yesterday(e.createdAt));
      default:
        return true;
    }
  });
  return (
    <div>
      <small>
        Your {sportsOnly ? "Sports " : ""}projects ·{" "}
        {kind === "yesterday" ? "yesterday (UTC) · " : ""}checked{" "}
        {new Date(result.updatedAt!).toLocaleTimeString()}
      </small>
      {data.incomplete && (
        <p role="alert">
          Some project details unavailable.{" "}
          <button onClick={result.reload}>Retry</button>
        </p>
      )}
      {!projects.length && <p>No matching records visible on this page.</p>}
      {projects.map((p) => (
        <details
          key={p.id}
          open={
            !!focus || kind === "yesterday" || kind === "decisions"
              ? true
              : undefined
          }
        >
          <summary>
            {p.module} · {p.name} · {p.status}
            {p.steps.some((s) => s.failureCode) ? " · Needs attention" : ""}
          </summary>
          {kind !== "yesterday" && (
            <>
              <ProjectObjective
                project={p}
                actor={actor}
                selected={p.id}
                observedAt={result.updatedAt}
              />
              {p.steps.map((s) => (
                <div className="office-step" key={s.id}>
                  <strong>
                    {s.icvId} · {stepState(s)}
                  </strong>
                  <p>
                    {s.name} · {s.capability} · {s.status} · attempts{" "}
                    {s.attempts}
                  </p>
                  <p>
                    Assignment reference {s.assignmentId} · Workflow{" "}
                    {s.workflowId}
                  </p>
                  {p.dependencies
                    .filter((d) => d.stepKey === s.stepKey)
                    .map((d) => (
                      <p key={d.dependsOn}>Depends on {d.dependsOn}</p>
                    ))}
                  {s.failureCode && (
                    <p role="alert">
                      {s.failureCode} · {projectStepStatus(s).guidance}
                    </p>
                  )}
                  {s.summary && <p>Recorded output: {s.summary}</p>}
                  <ProjectStepEvidence
                    step={s}
                    correlationId={p.correlationId}
                  />
                  {s.payload && (
                    <details>
                      <summary>Stored output · review separately</summary>
                      <pre>{JSON.stringify(s.payload, null, 2)}</pre>
                    </details>
                  )}
                </div>
              ))}
            </>
          )}
          <details open={kind === "yesterday" ? true : undefined}>
            <summary>Activity &amp; review history</summary>
            {p.events
              .filter((e) => kind !== "yesterday" || yesterday(e.createdAt))
              .map((e) => (
                <p key={e.id}>
                  {e.createdAt} · {e.actor} · {e.eventType} · {e.stepId || p.id}
                </p>
              ))}
          </details>
          {choose && (
            <button onClick={() => choose(p.id)}>Focus this project</button>
          )}{" "}
          <Link
            to={
              "/portal/mission-control?project=" +
              encodeURIComponent(p.id) +
              "#projects"
            }
          >
            Inspect, review or cancel in Mission Control
          </Link>
        </details>
      ))}
      {data.next && (
        <button onClick={() => setCursor(data.next)}>Next projects</button>
      )}
      {cursor && (
        <button onClick={() => setCursor(null)}>First projects</button>
      )}
    </div>
  );
}

export function OfficeAnswer({
  kind,
  conversation,
  selected,
}: {
  kind: OfficeIntent;
  conversation: string;
  selected?: string;
}) {
  const { actorId, role } = useGovernor();
  const [saved, save, failed] = useTabDraft(
    "staff:" + actorId,
    "office-focus:" + conversation,
    "",
    isString,
  );
  const [picked, pick] = useState<string>();
  if (role !== "Governor") return <p>Governor access required.</p>;
  const focus =
    picked ??
    (["stop", "continue", "evidence"].includes(kind) ? selected || saved : "");
  const readiness = kind === "investigate" || kind === "assessment";
  return (
    <section className="bemax-projects office" aria-label="Office records">
      {readiness && (
        <>
          <h3>MAX-SPORTS · Commercial readiness unverified</h3>
          <p>
            Module manifest: {sports.status} · {sports.capabilities.join(", ")}.
            The MAX-SPORTS pricing plan proposes tiers; it does not verify
            sales. Before offering one, verify delivery, feature access,
            entitlements and settlement.
          </p>
          <p>
            Founder decision: which tier and evidence should be reviewed first?
          </p>
          {kind === "investigate" && (
            <>
              <strong>Class B proposal · dispatch blocked</strong>
              <InvestigationPreview
                module="max-sport"
                name="MAX-SPORTS commercial readiness"
              />
              <p>
                Only {sports.eligibleICVs.join(", ")} is listed for this domain.
                Governor review of the research and analysis mandates is
                required. No assignment created.
              </p>
              <Registry />
            </>
          )}
        </>
      )}
      {(kind === "activity" || kind === "blocked") && (
        <RuntimeActivity blocked={kind === "blocked"} />
      )}
      {kind === "evidence" && !focus && <History />}
      {kind === "decisions" && <Decisions />}
      {["sports", "investigate", "assessment"].includes(kind) && (
        <Link to={PortalRegistry["max-sports"].path}>Open Sports Desk</Link>
      )}
      {focus ? (
        <button
          onClick={() => {
            save("");
            pick("");
          }}
        >
          Choose another project
        </button>
      ) : (
        <p>
          Expand a record to inspect its steps and evidence. Focus a project for
          follow-up questions.
        </p>
      )}
      {failed && <p>Tab recovery unavailable.</p>}
      <Work
        key={focus}
        actor={actorId}
        kind={kind}
        focus={focus}
        choose={
          focus
            ? undefined
            : (id) => {
                save(id);
                pick(id);
              }
        }
      />
    </section>
  );
}

function Twins() {
  const { loading, error, data } = useApi(getProducts, 30000);
  return (
    <>
      <p>
        <Link to="/portal/twin">Digital twin</Link> · Model of product history
        and dependencies
      </p>
      {loading
        ? "Reading products…"
        : error || !Array.isArray(data)
          ? "Product records unavailable."
          : data.length
            ? data.map((product) => (
                <p key={product.id}>
                  <Link
                    to={
                      "/portal/products/" +
                      encodeURIComponent(product.id) +
                      "/twin"
                    }
                  >
                    {product.name}
                  </Link>{" "}
                  · {product.divisionId} · Product status: {product.status}
                </p>
              ))
            : "No products returned."}
    </>
  );
}
export function Office() {
  const [showModels, setShowModels] = useState(false);
  const { role, actorId } = useGovernor();
  if (role !== "Governor") return null;
  return (
    <section className="panel office" aria-label="MAX office">
      <div className="eyebrow">MAX · OPERATING POSITION</div>
      <h2>Work &amp; decisions</h2>
      <Decisions />
      <Work kind="activity" actor={actorId} />
      <details>
        <summary>ICV Control Centre</summary>
        <Registry />
        <Link to="/portal/mission-control#icvs">Inspect orchestration</Link>
      </details>
      <details onToggle={(event) => setShowModels(event.currentTarget.open)}>
        <summary>MAX Virtualizations</summary>
        {showModels && <Twins />}
        <p>
          <Link to={PortalRegistry["max-sim"].path}>MAX-SIM</Link> · Simulation
          · Recorded scenario viewer, read only. Used by MAX-GAMES.
        </p>
        <p>
          <Link to={PortalRegistry["max-sports"].path}>MAX-SPORTS</Link> ·{" "}
          {sports.owner} · {sports.description} · {sports.status} manifest ·{" "}
          {sports.capabilities.join(", ")}. Replay and model views are not ICVs.
        </p>
        <p>
          <Link to="/beemax/modules">Software module catalog</Link> ·
          declarations only. See host runtime below for observed units.
        </p>
      </details>
    </section>
  );
}
