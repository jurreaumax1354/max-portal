import "./mission-control.css";
import { useState, type FormEvent } from "react";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import type { Duty } from "../../../../icvs/mmos/command";
import { departments, roles } from "../../../../icvs/mmos/roster";
import { briefs } from "./departmentBriefs";

const path = "/api/marketplace/local-command";
const load = (signal: AbortSignal) =>
  api<{ role: string; tasks: Duty[] }>(path, { signal });
const pending = (t: Duty) => ["Submitted", "Reviewed"].includes(t.decision);
const open = (t: Duty) => !["Closed", "Cancelled"].includes(t.state);
const date = (n: number) => new Date(n).toUTCString();
function Input({ name, label }: { name: string; label: string }) {
  return (
    <label>
      {label} <input name={name} required maxLength={300} />
    </label>
  );
}
export default function MissionControl() {
  const state = useApi(load, 30000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reserved, setReserved] = useState(false);
  const [filter, setFilter] = useState("All");
  if (!state.data || state.error)
    return (
      <section className="panel">
        <h2>Mission Control</h2>
        <p role="status">
          {state.loading
            ? "Checking assignment…"
            : "Workload unknown · " + state.error}
        </p>
        <button onClick={state.reload}>Retry command view</button>
      </section>
    );
  const { role, tasks } = state.data;
  const scope = departments.filter(
    (d) => !role.startsWith("D") || d.startsWith(role + " "),
  );
  const canCreate = role === "coordinator" || role.startsWith("D");
  async function submit(e: FormEvent<HTMLFormElement>, task?: Duty) {
    e.preventDefault();
    const form = e.currentTarget;
    const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
      "value",
    );
    if (!action || busy) return;
    setBusy(true);
    setError("");
    try {
      await api(path, {
        method: "POST",
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)),
          action,
          id: task?.id,
          revision: task?.revision,
        }),
      });
      form.reset();
      if (!task) {
        setReserved(false);
        setFilter("All");
      }
      state.reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Refresh to verify receipt",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel mission-control">
      <div className="eyebrow">
        Synthetic exercise · {role} · No operational authority
      </div>
      <h2>Mission Control</h2>
      <p>
        As of {date(state.updatedAt!)} · {tasks.filter(open).length} open ·{" "}
        {tasks.filter((t) => t.state === "Closed").length} closed ·{" "}
        {tasks.filter((t) => t.overdue).length} overdue ·{" "}
        {tasks.filter(pending).length} awaiting decision
      </p>
      <p>
        Institutional acceptance on hold · G3 identity, G4 payments and G5
        storage unverified · G6 staffing and policy approval pending. No launch
        authorization.
      </p>
      <details>
        <summary>Financial oversight · recovery on hold</summary>
        <p>
          Inspect financial evidence below for source, reviewer, disputed
          amounts and journal checkpoint. Settlement unknown without bank
          evidence.
        </p>
        <p>
          R1 · Local pair check only. Managed restore unqualified. Journal
          integrity alone cannot confirm payment consistency.
        </p>
        <p>
          R2 · Local read checkpoint recorded; independent custody pending. R3 ·
          Synthetic approval workflow. Pooled postings and real-person attestation
          unqualified.
        </p>
      </details>
      <h3>Executive brief</h3>
      <ul>
        {Object.entries({
          "Catalog and commerce": ["D03", "D04", "D05", "D06", "D07", "D08"],
          "Customer support": ["D09"],
          "Orders and fulfillment": ["D10"],
          Finance: ["D11"],
          "Reliability and incidents": ["D13"],
          Workforce: ["D14"],
          "Governance exceptions": ["D15"],
        })
          .filter(([, codes]) =>
            scope.some((d) => codes.includes(d.slice(0, 3))),
          )
          .map(([name, codes]) => {
            const rows = tasks.filter((t) => codes.includes(t.dept));
            return (
              <li key={name}>
                {name}:{" "}
                {rows.length
                  ? rows.filter(open).length +
                    " open duties · " +
                    rows.filter((t) => open(t) && t.escalated).length +
                    " escalated"
                  : "Unknown"}
              </li>
            );
          })}
      </ul>
      <h3>Department report</h3>
      <p>
        Local duty counts only. Expand a department for accountability and
        escalation. Operational KPIs unknown; assignments are simulations.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {[
                "Department",
                "Workload",
                "Completed incl. closed",
                "Escalated (open)",
                "Overdue",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scope.map((d) => {
              const code = d.slice(0, 3);
              const list = tasks.filter((t) => t.dept === code);
              return (
                <tr key={code}>
                  <td>
                    <details>
                      <summary>{d}</summary>
                      {briefs[code].map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                    </details>
                  </td>
                  <td>
                    {list.length
                      ? list.filter(open).length + " open"
                      : "Unknown · no records"}
                  </td>
                  <td>
                    {
                      list.filter((t) =>
                        ["Closed", "Completed"].includes(t.state),
                      ).length
                    }
                  </td>
                  <td>{list.filter((t) => open(t) && t.escalated).length}</td>
                  <td>{list.filter((t) => t.overdue).length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {canCreate && (
        <details>
          <summary>Create a duty</summary>
          <form onSubmit={(e) => submit(e)}>
            <fieldset disabled={busy}>
              <label>
                Department{" "}
                <select name="dept">
                  {scope.map((d) => (
                    <option key={d} value={d.slice(0, 3)}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Assignment{" "}
                <select name="owner">
                  <option value="role">Department lead</option>
                  <option value="icv">Supervised department ICV</option>
                </select>
              </label>
              <Input name="description" label="Action description" />
              <Input name="evidence" label="Supporting reference" />
              <label>
                Approval{" "}
                <select
                  name="scope"
                  value={reserved ? "reserved" : "routine"}
                  onChange={(e) => setReserved(e.target.value === "reserved")}
                >
                  <option value="routine">Routine rehearsal</option>
                  <option value="reserved">Founder decision required</option>
                </select>
              </label>
              {reserved && (
                <>
                  <Input name="risk" label="Risk" />
                  <Input name="impact" label="Impact" />
                  <Input name="recommendation" label="Recommendation" />
                </>
              )}
              <button value="Create">Record duty</button>
            </fieldset>
          </form>
        </details>
      )}
      <h3>Duty queue and Founder decisions</h3>
      <label>
        Show{" "}
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          {[
            "All",
            "Decision register",
            "Overdue",
            "Escalated",
            ...scope.map((d) => d.slice(0, 3)),
          ].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      <button onClick={state.reload}>Refresh duties</button>
      {error && <p role="alert">{error}</p>}
      {!tasks.length && <p>No synthetic duties recorded.</p>}
      {tasks
        .filter(
          (t) =>
            filter === "All" ||
            filter === t.dept ||
            (filter === "Decision register" && t.packet) ||
            (filter === "Overdue" && t.overdue) ||
            (filter === "Escalated" && t.escalated),
        )
        .reverse()
        .map((t) => (
          <article key={t.id}>
            <h4>
              {t.dept} · {t.description} · {t.state}
            </h4>
            <p>
              {t.owner} · {roles[Number(t.dept.slice(1)) - 1]} available in
              simulation · {Math.floor(t.ageMs / 60000)} min · Due{" "}
              {date(t.dueAt)} · {t.policy} {t.overdue ? "· Overdue" : ""}{" "}
              {t.escalated ? "· Escalated to D02" : ""}
            </p>
            <p>
              {t.packet ? "Decision" : "Duty"} {t.id} · {t.decision}
            </p>
            {t.packet && (
              <p>
                Risk: {t.packet.risk} · Impact: {t.packet.impact} ·
                Recommendation: {t.packet.recommendation}
              </p>
            )}
            <details>
              <summary>History and conditions ({t.revision})</summary>
              <ol>
                {t.history.map((h) => (
                  <li key={h.revision}>
                    {date(h.at)} · {h.actor} · {h.action} · {h.note} ·{" "}
                    {h.evidence}
                  </li>
                ))}
              </ol>
            </details>
            {!!t.actions.length && (
              <form onSubmit={(e) => submit(e, t)}>
                <fieldset disabled={busy}>
                  <Input name="note" label="Note or conditions" />
                  <Input name="evidence" label="Evidence reference" />
                  {t.actions.map((a) => (
                    <button key={a} value={a}>
                      {a}
                    </button>
                  ))}
                </fieldset>
              </form>
            )}
          </article>
        ))}
    </section>
  );
}
