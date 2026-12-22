import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { MiiRun, Space, priority } from "../../../../../../icvs/mii";
import type { academyEvidenceRequests, academyFactoryState, academyQualification, academyReviewHandling } from "../../../../../../icvs/mii-readiness";
import { api } from "../../../api/client";
import { useApi } from "../../../hooks/useApi";
import { MiiSnapshots } from "./MiiSnapshots";
import { useGovernor } from "../../../layouts/GovernorLayout";

const load = (signal: AbortSignal) => api<{
  spaces: Space[];
  runtime?: { targets: { id: string; label: string }[]; unavailable: string[]; truncated?: string[] };
  priority: typeof priority;
  recent: MiiRun[];
  academyQualification?: typeof academyQualification;
  academyFactory?: ReturnType<typeof academyFactoryState> & { registrationAvailable: boolean };
  academyEvidenceRequests?: typeof academyEvidenceRequests;
  academyReviewHandling?: typeof academyReviewHandling;
}>("/api/mii", { signal });

function Workspace() {
  const state = useApi(load);
  const [command, setCommand] = useState("");
  const [current, setCurrent] = useState<MiiRun>();
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [registering, setRegistering] = useState(false);
  const pending = useRef<{ command: string; key: string } | undefined>(undefined);
  const locked = useRef(false);

  async function execute(event: FormEvent) {
    event.preventDefault();
    if (locked.current || !command.trim()) return;
    locked.current = true;
    setRunning(true);
    setError("");
    const name = command.trim();
    if (pending.current?.command !== name) pending.current = { command: name, key: crypto.randomUUID() };
    try {
      const { run } = await api<{ run: MiiRun }>("/api/mii", { method: "POST",
        headers: { "Idempotency-Key": pending.current.key }, body: JSON.stringify({ command: name }) });
      setCurrent(run);
      pending.current = undefined;
      state.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to run MII.");
    } finally {
      locked.current = false;
      setRunning(false);
    }
  }

  async function registerAcademy() {
    if (registering) return;
    setRegistering(true);
    setError("");
    try {
      await api("/api/factory/academy-registration", { method: "POST", body: "{}" });
      state.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to register the private candidate.");
    } finally {
      setRegistering(false);
    }
  }

  const run = current ?? state.data?.recent[0];
  const commercial = state.data?.priority ?? run?.priority;
  const academy = state.data?.academyQualification;
  const factory = state.data?.academyFactory;
  const execution = run?.execution;
  const progress = new Map(execution?.targets.map(target => [target.id, target]));
  const counts = (["complete", "partial", "blocked"] as const).map(status =>
    `${execution?.targets.filter(target => target.status === status).length ?? 0} ${status}`);
  return <section className="panel" aria-labelledby="mii-title">
    <h2 id="mii-title">MAX Instantaneous Instantiation</h2>
    {commercial && <p>{commercial.objective}: {commercial.candidate} · Last verified commercial gates: {commercial.lastVerifiedCommercialGates}/{commercial.gates.length} ({commercial.authority}).</p>}
    {academy && <>
      <p><strong>Canonical candidate:</strong> <code>{academy.candidateId}</code> · <strong>Accountable owner:</strong> {academy.designation.accountableOwner}</p>
      <p><strong>Release authority:</strong> {academy.designation.releaseAuthority}. {academy.designation.authority}.</p>
      <p>Independent legal and IP ownership verification is outstanding.</p>
      <dl>
        <dt>Technical readiness</dt><dd>{academy.technicalReadiness}</dd>
        <dt>Evidence readiness</dt><dd>{academy.evidenceReadiness}</dd>
        <dt>Commercial qualification</dt><dd>{academy.status}</dd>
        {factory && <>
          <dt>Factory registration</dt>
          <dd>{factory.state === "registered" ? <>Registered as <code>{factory.productId}</code> (paused)</>
            : factory.state === "conflict" ? "Conflicting Factory record" : "Not registered"}</dd>
          <dt>Factory release authorisation</dt><dd>Not granted</dd>
        </>}
      </dl>
      {factory?.registrationAvailable && factory.state === "unregistered" &&
        <button type="button" disabled={registering} onClick={registerAcademy}>Register private Factory candidate</button>}
    </>}
    {!!state.data?.academyEvidenceRequests?.length && <details>
      <summary>Academy qualification evidence needed</summary>
      {academy && <p>Verified private draft SHA-256: <code>{academy.provenance.draftSha256}</code>. Original lesson commit: <code>{academy.provenance.lessonCommit}</code> ({academy.provenance.lessonSource}).</p>}
      {state.data.academyReviewHandling && <details>
        <summary>Private evidence handling and review output</summary>
        <p>{state.data.academyReviewHandling.access}</p>
        <p>{state.data.academyReviewHandling.destination}</p>
        <p>{state.data.academyReviewHandling.retention}</p>
        <p>{state.data.academyReviewHandling.reviewOutput}</p>
      </details>}
      {state.data.academyEvidenceRequests.map(gate => <details key={gate.gate}>
        <summary>{gate.gate}{gate.status && ` · ${gate.status.replaceAll("_", " ")}`}</summary>
        {gate.localBasis && <p>{gate.localBasis}</p>}
        {!!gate.sources?.length && <p>References: {gate.sources.join("; ")}.</p>}
        {gate.custodian && <p><strong>Custodian:</strong> {gate.custodian}.</p>}
        <p><strong>Reviewer required:</strong> {gate.reviewer}. {gate.reviewerDelegation === null && "No independent delegation recorded."}</p>
        {gate.access && <p><strong>Access required:</strong> {gate.access}</p>}
        {gate.progress && <dl>
          <dt>Original evidence identified</dt><dd>{gate.progress.originalRecordId ?? "No original record ID established"}</dd>
          <dt>Evidence accessible</dt><dd>{gate.progress.access === "not-established" ? "No approved read path established" : gate.progress.access}</dd>
          <dt>Evidence reviewed</dt><dd>{gate.progress.evidenceReviewed ? "Yes" : "No"}</dd>
          <dt>Independent reviewer appointed</dt><dd>{gate.progress.reviewerAppointed ? "Yes" : "No"}</dd>
          <dt>Review completed</dt><dd>{gate.progress.reviewCompleted ? "Yes" : "No"}</dd>
          <dt>Gate genuinely verified</dt><dd>{gate.progress.gateVerified ? "Yes" : "No"}</dd>
        </dl>}
        {gate.reviewScope && <>
          <p><strong>Original required:</strong> {gate.reviewScope.originalRecord}</p>
          <p><strong>Minimum disclosure:</strong> {gate.reviewScope.minimumDisclosure}</p>
          <p><strong>Delegation scope:</strong> <code>{gate.reviewScope.candidateId}</code> · {gate.reviewScope.gate}</p>
          <p><strong>Reviewer must be independent of:</strong> {gate.reviewScope.independentOf}</p>
          <p><strong>Verification criteria:</strong> {gate.reviewScope.verify}</p>
        </>}
        <p><strong>Outstanding:</strong> {gate.needed}</p>
      </details>)}
    </details>}
    <MiiSnapshots namedRunId={run?.id} />
    <form className="mission-command" onSubmit={execute}>
      <label htmlFor="mii-command">MAX target command</label>{" "}
      <input id="mii-command" list="mii-spaces" value={command} placeholder="MAX-GEOS BANG" maxLength={160}
        disabled={running} onChange={event => { setCommand(event.target.value); setCurrent(undefined); setError(""); }} />
      <datalist id="mii-spaces">
        {import.meta.env.DEV && <option value="ECOSYSTEM BANG" label="Local ecosystem reconciliation" />}
        {state.data?.spaces.map(space => <option key={space.id} value={space.id + " BANG"} />)}
        {state.data?.runtime?.targets.map(target => <option key={target.id} value={target.id + " BANG"} label={target.label} />)}
      </datalist>{" "}
      <button disabled={running || !command.trim()}>{running ? "Running…" : "Run MII"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {state.error && <p role="alert">MII registry or history is unavailable. <button onClick={state.reload}>Retry</button></p>}
    {!!state.data?.runtime?.unavailable.length && <p role="status">
      Registry unavailable: {state.data.runtime.unavailable.join(", ")}.
    </p>}
    {!!state.data?.runtime?.truncated?.length && <p role="status">
      The registry list is limited for {state.data.runtime.truncated.join(", ")}. An exact target command can still address a record outside the list.
    </p>}
    {run && <section aria-live="polite">
      <h3>{run.target}: {run.status}</h3>
      {run.next && <p>{run.next}</p>}
      <p>Recorded {new Date(run.observedAt).toLocaleString()}</p>
      {execution && <p>{execution.targets.length} targets: {counts.join(", ")}. {execution.batches} dispatches, up to {execution.widestBatch} checks in parallel.
        {(execution.unavailableRegistries.length > 0 || execution.truncatedRegistries.length > 0) &&
          " This receipt covers only the available and listed registry records."}</p>}
      {run.results.map(({ space, verification }) => <details key={space.id} open={space.id === run.target}>
        <summary>{space.id} · {verification.outcome}{progress.has(space.id) && ` · ${progress.get(space.id)!.status}`}</summary>
        {space.label && <p>{space.label}</p>}
        <p><strong>Baseline:</strong> {space.baseline.summary}</p>
        <p><strong>Future state:</strong> {space.future?.summary ?? "Authoritative specification unavailable."}</p>
        <p><strong>Verification:</strong> {verification.evidence}{" "}
          {verification.worldId && <Link to="/portal/domains/max-games">Open World lab</Link>}</p>
        <ul>{space.delta.map(item => <li key={item.requirement}>{item.requirement} ({item.dependency})</li>)}</ul>
        {progress.has(space.id) && <p><strong>Readiness:</strong> {progress.get(space.id)!.force.basis} {progress.get(space.id)!.next}</p>}
        {!!progress.get(space.id)?.force.blockers?.length && <ul aria-label="Readiness blockers">
          {progress.get(space.id)!.force.blockers.map(blocker => <li key={blocker.category + blocker.requirement}>
            {blocker.category.replaceAll("-", " ")}: {blocker.requirement}
          </li>)}
        </ul>}
      </details>)}
    </section>}
    {!!state.data?.recent.length && <details>
      <summary>Recent commands</summary>
      <ul>{state.data.recent.map(item => <li key={item.id}>
        <button type="button" onClick={() => setCurrent(item)}>{item.target} · {new Date(item.observedAt).toLocaleString()}</button>
      </li>)}</ul>
    </details>}
  </section>;
}

export function MiiPanel() {
  const { actorId, role } = useGovernor();
  return role === "Governor" ? <Workspace key={actorId} /> : null;
}
