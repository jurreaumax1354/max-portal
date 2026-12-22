import { marketplaceQualificationEnvironment } from "../../../../../../icvs/mii-marketplace";
import { useCallback, useRef, useState, type FormEvent } from "react";
import type { SnapshotRunView } from "../../../../../../icvs/mii-snapshots";
import type { ExecutionTarget } from "../../../../../../icvs/mii-space-execution";
import type { MiiRun } from "../../../../../../icvs/mii";
import { api } from "../../../api/client";
import { useApi } from "../../../hooks/useApi";

const endpoint = "/api/mii/snapshots";
const list = (signal: AbortSignal) => api<{ runs: { id: string; observedAt: string; mode?: "named" | "snapshots" | "historical-named" }[] }>(endpoint, { signal });
const targets = (signal: AbortSignal) => api<{ targets: ExecutionTarget[] }>(endpoint + "?view=targets", { signal });

export function MiiSnapshots({ namedRunId }: { namedRunId?: string }) {
  // A named command can append to the same history without changing the form.
  const recent = useApi(useCallback((signal: AbortSignal) => list(signal), [namedRunId]));
  const registry = useApi(targets);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [run, setRun] = useState<SnapshotRunView>();
  const proof = run?.graph.find(n => n.requirement.id === "hosting-boundary")?.result?.runtimeProof;
  const [legacy, setLegacy] = useState<MiiRun>();
  const [allowLocalWrites, setAllow] = useState(false);
  const [allowSportsDemonstration, setSports] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const pending = useRef<{ body: string; key: string } | undefined>(undefined);

  async function request(work: () => Promise<{ run?: SnapshotRunView; legacy?: MiiRun }>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try { const value = await work(); setRun(value.run); setLegacy(value.legacy); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Snapshot run unavailable."); }
    finally { recent.reload(); locked.current = false; setBusy(false); }
  }
  function start(event: FormEvent) {
    event.preventDefault();
    if (locked.current) return;
    let body: string;
    try { body = JSON.stringify({ source: JSON.parse(source), target: JSON.parse(target), allowLocalWrites, allowSportsDemonstration }); }
    catch { setError("Supply valid JSON for both snapshots."); return; }
    if (pending.current?.body !== body) pending.current = { key: crypto.randomUUID(), body };
    const key = pending.current.key;
    void request(async () => {
      const result = await api<{ run: SnapshotRunView }>(endpoint, {
        method: "POST", headers: { "Idempotency-Key": key }, body,
      });
      pending.current = undefined;
      return result;
    });
  }
  const [envelope, setEnvelope] = useState("");
  function submitDecision() {
    if (!run || !allowLocalWrites) return;
    let response;
    try { response = JSON.parse(envelope); }
    catch { setError("Supply a signed JSON envelope."); return; }
    void request(async () => {
      const result = await api<{ run: SnapshotRunView }>(endpoint, { method: "POST",
        body: JSON.stringify({ resume: run.id, allowLocalWrites, response }) });
      setEnvelope("");
      return result;
    });
  }
  function resume() {
    if (run) void request(() => api(endpoint, { method: "POST", body: JSON.stringify({ resume: run.id, allowLocalWrites, allowSportsDemonstration }) }));
  }

  return <details>
    <summary>Run a source-to-target snapshot iteration</summary>
    <p>Use reference-only JSON. Keep credentials and protected record contents out of snapshots. Execution is available in isolated local Portal environments.</p>
    <details>
      <summary>Registered execution targets</summary>
      <p>Availability describes the local interface, not execution authority or proof of completed work.</p>
      {registry.error && <p>Execution contracts could not be loaded.</p>}
      {registry.data?.targets.map(target => <details key={target.id}>
        <summary>{target.id} · {target.operations.some(op => op.availability === "available") ? "Local interface available" : "Executor unavailable"}</summary>
        <p>{target.environment} · {target.sourceRepository}. {target.sourceBasis}</p>
        <p>{target.authority} {target.restrictions.join(" ")}</p>
        <p>Declared dependencies: {target.dependencies.join(", ") || "None"}.</p>
        {target.operations.length > 0 && <ul>{target.operations.map(op => <li key={op.kind}>
          <strong>{op.kind} · {op.availability}</strong> — {op.blocker ?? op.boundary} {op.permission}. {op.evidence}
          <details><summary>Adapter contract</summary><p>{op.adapter} · {op.interface}. {op.input} {op.retry} {op.timeout}</p></details>
        </li>)}</ul>}
      </details>)}
    </details>
    <form onSubmit={start}>
      <button type="button" disabled={busy} onClick={() => {
        const pair = marketplaceQualificationEnvironment();
        setSource(JSON.stringify(pair.source, null, 2));
        setTarget(JSON.stringify(pair.target, null, 2));
        setAllow(false);
        setSports(false);
        setRun(undefined);
        setLegacy(undefined);
      }}>Load MAX-MARKETPLACE environment</button>
      <label>Source snapshot JSON<textarea rows={6} value={source} onChange={e => setSource(e.target.value)} required /></label>
      <label>Target snapshot JSON<textarea rows={6} value={target} onChange={e => setTarget(e.target.value)} required /></label>
      <label><input type="checkbox" checked={allowLocalWrites} onChange={e => setAllow(e.target.checked)} />
        Allow local proofs, disposable Marketplace setup, synthetic sign-in and governed ICV queuing for this request</label>
      <label><input type="checkbox" checked={allowSportsDemonstration} onChange={e => setSports(e.target.checked)} disabled={!allowLocalWrites} />
        Authorise the local MAX-SPORTS research demonstration for this request</label>
      <button disabled={busy || !source.trim() || !target.trim()}>Validate and run snapshots</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {recent.data?.runs.length ? <ul aria-label="MII execution history">
      {recent.data.runs.map(entry => <li key={entry.id}>
        <button type="button" disabled={busy} onClick={() => void request(() => api(endpoint + "?run=" + encodeURIComponent(entry.id)))}>
          Inspect {entry.observedAt} · {entry.mode ?? "snapshots"} · {entry.id.replace(/^mii:/, "").slice(0, 8)}
        </button>
      </li>)}
    </ul> : null}
    {recent.error && <p>MII history is unavailable.</p>}
    {legacy && <section aria-label="Historical MII receipt">
      <h3>{legacy.target} · {legacy.status}</h3>
      <p>This archived command receipt predates stored source and target snapshots. It cannot be resumed.</p>
      <ul>{legacy.results.map(result => <li key={result.space.id}>{result.space.id}: {result.verification.evidence}</li>)}</ul>
    </section>}
    {run && <section aria-label="Snapshot iteration result">
      <h3>Snapshot iteration: {run.status}</h3>
      <p>{run.target.scope.project} · {run.graph.filter(node => node.result?.gap === "SATISFIED").length} of {run.graph.length} requirements satisfied</p>
      <p>Run <code>{run.id}</code></p>
      <dl>
        <dt>Source identity</dt><dd>{run.source.id} · {run.source.version} · {run.source.provenance.ref} · <code>{run.source.digest}</code></dd>
        <dt>Target identity</dt><dd>{run.target.id} · {run.target.version} · {run.target.provenance.ref} · <code>{run.target.digest}</code></dd>
      </dl>
      {run.status !== "complete" && <button type="button" disabled={busy} onClick={resume}>Resume unfinished work</button>}
      {["wp011-r2","wp012-v1","wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(run.target.version) && <section aria-label="Developer staging readiness">
        <h4>Marketplace · developer staging</h4>
        {run.target.version==="wp012-v1" && <p>WP012 · {proof?.domains?.local.find(line=>line.startsWith("Signed catalogue")) ?? "Awaiting local catalogue inspection."}</p>}
        <p>{proof?.domains?.local.find(line=>line.startsWith("Private signed")) ?? "Waiting for local event verification."}</p>
        {["wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(run.target.version) && <>
          {run.target.version==="wp016-v1" ? <p>WP016 · Private staging approval does not authorize commercial release or live payments.</p> : run.target.version==="wp015-v1" ? <p>WP015 · Private staging scope approved. Awaiting verified no-cost account, private ingress, tester grants, delivery and recovery evidence.</p> : run.target.version==="wp014-v1" ? <p>WP014 · Founder scope: private staging and no-card sandbox only. Account eligibility, service identities and operator grants still unverified.</p> :
          <p>WP013 · Private staging blocked. Separate Founder instruction and scoped approvals required.</p>}
          {run.acquisition?.filter(packet=>packet.academy).map(packet=>
            <p key={packet.scope}>{packet.readiness?.find(r=>r.environment==="staging")?.next} · {packet.authorizations.length} active authority decisions. No sandbox provider selected.</p>)}
        </>}
        <p>Hosted activation blocked · dedicated D1, identity, delivery and approval required. BEEMAX requires scoped delegation.</p>
        <p>Stripe · PayPal Checkout · Square · Braintree: no provider sandbox transaction verified.</p>
      </section>}
      {proof && <details>
        <summary>Runtime inspection · {proof.application} · {proof.environment}</summary>
        <p>{proof.runtime} · {proof.version} · {proof.storage}</p>
        <p>Synthetic catalogue benchmark: {proof.benchmark.requests} requests at concurrency {proof.benchmark.concurrency},
          p95 {proof.benchmark.p95Ms} ms, {proof.benchmark.errors} errors. Hosted: {proof.capacity}.</p>
        <p>Worker SHA-256 <code>{proof.artifact}</code> · configuration <code>{proof.configuration}</code></p>
        <ul>{Object.entries(proof.checks).map(([name, ok]) => <li key={name}>{name}: {ok ? "declared" : "gap"}</li>)}</ul>
        {proof.domains && <details>
          <summary>Marketplace independence · local proof and hosted dependencies</summary>
          <p>Customer authority: {proof.domains.manifest.ownership.customer} · {proof.domains.manifest.ownership.database} · {proof.domains.manifest.ownership.service}</p>
          {proof.domains.local.map(e => <p key={e}>{e}</p>)}
          <p>{proof.domains.manifest.ownership.delivery}</p>
          {Object.entries(proof.domains.hosted).map(([environment, edges]) => <details key={environment}>
            <summary>{environment} · hosted isolation unverified · {edges.length} dependencies</summary>
            <ul>{edges.map(edge => <li key={edge.kind + edge.target}>
              <strong>{edge.source} → {edge.target}: {edge.state}</strong> ({edge.evidence}). {edge.impact} {edge.next}
            </li>)}</ul>
          </details>)}
        </details>}
        <p>{proof.contract.workload}</p>
        {Object.entries(proof.contract.services).map(([id, limits]) => <details key={id}>
          <summary>{id} · proposed resource floors</summary>
          <p>{Object.entries(limits).map(([key, value]) => key + ": " + value).join(" · ")}</p>
        </details>)}
        <p>Monitoring required: {proof.contract.telemetry.join(", ")}. {proof.contract.incidence}</p>
      </details>}
      {run.acquisition?.length ? <section aria-label="Authority and evidence">
        <h4>Authority and evidence</h4>
        <p>Requests grant no access. Accepted records are attestations only. Qualification and activation remain separate.</p>
        <table aria-label="Origin authority coverage">
          <thead><tr><th>Origin</th><th>Intake</th><th>Issuer registrations</th><th>Verified gates</th></tr></thead>
          <tbody>{Array.from(new Set(["MAX-GAMES", "MAX-MEDIA", "MAX-SPORTS", "MAX-ACADEMY",
            ...run.acquisition.map(p => p.origin.toUpperCase())])).map(origin => {
            const packets = run.acquisition!.filter(p => p.origin.toUpperCase() === origin);
            return packets.length ? packets.map(p => <tr key={p.scope}>
              <td>{p.origin}</td><td>{p.offering} · {p.version}</td><td>{p.issuers.length}</td>
              <td>{p.gates.filter(g => g.verification === "verified").length}/{p.gates.length}</td>
            </tr>) : <tr key={origin}><td>{origin}</td><td colSpan={3}>No scoped intake in this run</td></tr>;
          })}</tbody>
        </table>
        {run.acquisition.map(packet => <details key={packet.scope}>
          <summary>{packet.origin} / {packet.offering} · {packet.version} · {packet.rows.length} requests</summary>
          {packet.firstRevenue && <section aria-label="First revenue readiness">
            <h4>First revenue · {packet.firstRevenue.revenue} · WP003 {packet.firstRevenue.independentlyVerified}/9</h4>
            {packet.firstRevenue.lifecycle?.map(phase => <details key={phase.id}>
              <summary>{phase.id} · {phase.status.replaceAll("_", " ")}</summary>
              {phase.missing.length > 0 && <p>Still required: {phase.missing.join(" · ")}</p>}
            </details>)}
            <h5>Source onboarding · private Academy evidence</h5>
            {packet.inputs?.bindings.map(b => <p key={b.boundary}>{b.boundary}: {b.ready ? "Connected" : "Unavailable"} · required: {b.minimumPermissions.join(", ")}</p>)}
            {packet.inputs?.gates.map(g => <details key={g.gate}>
              <summary>{g.gate} · {g.intake.state} · {g.intake.connected ? "Scoped source connected" : "No live gate source"}</summary>
              <p>{g.required} · {g.reviewerRole} · {g.intake.custodian ?? "Custodian unconfirmed"}</p>
              <p>{g.reason} {g.next}</p>
            </details>)}
            <p>{packet.firstRevenue.artifact} {packet.firstRevenue.readyInputs.length} requests ready for a signed decision.</p>
            <p>{packet.firstRevenue.gates.map(g => g.gate + ": " + g.status).join(" · ")}</p>
            {packet.firstRevenue.stages.map(s => <details key={s.id}>
              <summary>{s.id} · {s.outstanding.length} outstanding decisions · {s.unverified.length} unverified gates</summary>
              <p>{s.action} {s.next}</p>
              <p>{s.outstanding.join(", ")}</p>
            </details>)}
          </section>}
          <p>Scope <code>{packet.scope}</code> · Artifact <code>{packet.digest}</code> · Source {packet.source}</p>
          <p>Environment: {packet.environment} · {packet.authorizations.length} current authenticated decisions.
            {packet.academy && " Academy lesson source: MAX-CHESS. The draft is not a release."}</p>
          {packet.readiness?.map(r => <details key={r.environment}>
            <summary>Hosted runtime readiness · {r.environment} · {r.hostedVerified ? "environment verified" : "blocked"}</summary>
            <p>{r.next}</p>
            <p>Evidence connection: {r.connected ? "authenticated" : "unavailable"} · observation: {r.validated ? "validated" :
              r.received ? "unverified" : "absent"} · runtime connection: {r.hostedConnection ? "attested" : "unverified"} · {r.capacity}</p>
            <p>Provenance: {r.expected ?? "no independently approved observation digest"} · production readiness: {r.productionReady ? "verified" : "not established"} ·
              production decision: {r.productionDecision ? "on record" : "absent"} · release decision: {r.releaseDecision ? "on record" : "absent"}</p>
            <p>Unverified isolation and network controls: {r.isolation.join(", ") || "none"}</p>
            <p>Missing settings: {r.missing.join(", ") || "none"} · recovery gaps: {r.recovery.join(", ") || "none"}</p>
            <details><summary>Credential reference checks</summary>
              <ul>{r.configuration.map(c => <li key={c.name}>{c.name}: {c.status}</li>)}</ul>
            </details>
            <table aria-label={r.environment + " providers and health"}>
              <thead><tr><th>Service</th><th>Agreement</th><th>Capacity gaps</th><th>Incident status</th></tr></thead>
              <tbody>{r.providers.map(s => <tr key={s.id}><td>{s.id}</td><td>{s.status}
                  {s.registryRef && <p>Evidence: <code>{s.registryRef}</code> · renewal deadline (ms): {s.renewBy} · expires (ms): {s.expiresAt}</p>}</td>
                <td>{s.gaps.length === Object.keys(proof?.contract.services[s.id] ?? {}).length ? "All limits unverified" : s.gaps.join(", ") || (s.measured ? "none" : "load or failover evidence missing")}</td>
                <td>{s.incident}</td></tr>)}</tbody>
            </table>
          </details>)}
          {packet.inputs && <>
            <h5>Authority inputs · {packet.inputs.inputs.length} requests</h5>
            <p>{packet.inputs.controls.submission}</p>
            <p>{packet.inputs.inputs.filter(i => i.independent).length} without outstanding parent decisions · {packet.inputs.inputs.filter(i => i.readyForDecision).length} ready for a signed response</p>
            <details><summary>Origin manifests and authority boundaries</summary>
              {packet.inputs.manifests.map(m => <details key={m.space}>
                <summary>{m.space} · {m.candidate ? "scoped requirements" : "no scoped output"}</summary>
                <p>{m.boundary}. {m.next}</p>
                <p>Input types: {m.required.join(", ")}</p>
              </details>)}
            </details>
            <details><summary>Commercial and operational blockers</summary>
              {packet.inputs.requirements.map(r => <details key={r.id}>
                <summary>{r.id} · {r.outstanding.length} inputs outstanding · {r.unverified.length} gates unverified</summary>
                <p>{r.check}. {r.implementation}</p>
                <p>{r.next}</p>
              </details>)}
            </details>
            <details><summary>Submission history · {packet.submissions?.length ?? 0} events</summary>
              <p>Verification here concerns the envelope at intake. Current authority and commercial gates are checked separately.</p>
              {packet.submissions?.map(e => <p key={e.digest + e.state}>{new Date(e.at).toISOString()} · {e.request} · {e.state} · {e.reason} <code>{e.digest}</code></p>)}
            </details>
            <details><summary>Input specification and verification rules</summary>
              <p>{packet.inputs.controls.verification} {packet.inputs.controls.validity} {packet.inputs.controls.connection}</p>
              <p>Required decision fields: {packet.inputs.controls.fields.join(", ")}</p>
            </details>
          </>}
          <h5>Source onboarding · recent observations: {packet.sourceHistory?.length ?? 0}</h5>
          <p>Local request records · independent Factory registration {packet.factoryMatched ? "matched" : "not confirmed"}.
            Registration does not authorise release.</p>
          {packet.sources?.map((s, index) => <details key={s.boundary + index}>
            <summary>{s.boundary} · {s.status} · {s.mode}</summary>
            {s.stages && <ol>{Object.entries(s.stages).map(([stage, status]) => <li key={stage}>{stage}: {status}</li>)}</ol>}
            <p>{s.source ?? "Unidentified"} · owner {s.owner ?? "unknown"} · custodian {s.custodian ?? "unknown"}</p>
            <p>Identity {s.verified ? "checked" : "unverified"} · permission {s.mode === "synthetic" ? "rehearsal only" : s.authorized ? "validated" : "missing"} ·
              {s.connected ? " live connection" : s.attempted ? " no live connection" : " not attempted"}. {s.next}</p>
            <p>{s.registration} {s.verification} {s.approval} {s.until && "expires " + new Date(s.until).toISOString()}</p>
            {s.acquisitions.map(a => <p key={a.item}>{a.item}: {a.result} <code>{a.digest}</code></p>)}
            {packet.sourceHistory?.map(h => <p key={h.at}>{new Date(h.at).toISOString()} · {h.sources.find(item => item.boundary === s.boundary && item.registration === s.registration)?.status}</p>)}
          </details>)}
          <details><summary>Issuer directory · {packet.issuers.length} scoped registrations</summary>
            {!packet.issuers.length && <p>No trusted issuer established for this scope.</p>}
            {packet.issuers.map((key, i) => <p key={i}>{key.request} · {key.issuer} · {key.role} · {key.status}
              {key.synthetic && " (synthetic)"} · {key.registration} · Key fingerprint <code>{key.fingerprint}</code></p>)}
          </details>
          {packet.inputs && <details><summary>Nine-gate dependencies and verification</summary>
            {packet.inputs.gates.map(g => <details key={g.gate}><summary>{g.gate} · {g.verification}</summary>
              <p>{g.required} · Independent review: {g.reviewerRole}</p>
              <p>Outstanding: {g.outstanding.join(", ") || "See gate assessment"}. Founder controls: {g.founder.join(", ")}.</p>
              <p>{g.reason} {g.next}</p>
            </details>)}
          </details>}
          <ul>{packet.gates.map(g => <li key={g.gate}>{g.gate}: {g.required} · {g.reviewerRole} · review {g.review} · WP003 {g.verification}. {g.reason} {g.evidence && <code>{g.evidence}</code>}</li>)}</ul>
          {["Founder decisions", "Evidence and operations"].map((group, index) => <section key={group}>
            <h5>{group}</h5>
            {packet.rows.filter(row => (row.issuerRole === "founder") === (index === 0)).map(row =>
              <details key={row.id}>
                <summary>{row.id} · {row.status} · {row.issuerRole} · {row.resolution} · {row.acquisitionState}</summary>
                <p>{row.boundary} · {row.method} · {row.responsible || "Authority unidentified"} · {row.received ? "decision recorded" : "no authenticated decision"}</p>
                {packet.inputs?.inputs.filter(i => i.id === row.id).map(i => <div key={i.id}>
                  <p>{i.category} · Directory permission: {i.directoryPermission} · Read scope: {i.permission}</p>
                  <p>Missing chain: {i.missing.join(" → ") || "No missing parents"} · Unlocks: {i.unlocks.join(", ") || "Terminal input"}</p>
                  <p>Gate impact: {i.gates.join(", ")}. {i.next}</p>
                </div>) ?? <p>{row.next}</p>}
                <p>{row.requirement}: {row.purpose}</p>
                <p>Requires: {row.needs.join(", ") || "No prerequisite"}. {row.blockers.length ? "Blocked by: " + row.blockers.join(", ") : "Current status: " + row.status}.</p>
                <code>Previous: {row.previous} · Parents: {JSON.stringify(row.parents)}</code>
                {packet.history.filter(entry => entry.decision.request === row.id).map(entry =>
                  <details key={entry.id}><summary>{entry.decision.issuer} · {entry.decision.action} · {new Date(entry.recorded).toISOString()}</summary>
                    <pre>{JSON.stringify(entry.decision, null, 2)}</pre></details>)}
              </details>)}
          </section>)}
        </details>)}
        <button type="button" disabled={busy} onClick={() => void request(() => api(endpoint + "?run=" + encodeURIComponent(run.id)))}>
          Refresh source and submission status</button>
        <label>Signed response (references only)
          <textarea value={envelope} onChange={event => setEnvelope(event.target.value)} /></label>
        <button type="button" disabled={busy || !allowLocalWrites || !envelope.trim()} onClick={submitDecision}>
          Validate response and resume</button>
      </section> : null}
      {run.graph.map(({ requirement, gap, action, duplicateClaims, result, sourceEvidence }) => <details key={requirement.id}>
        <summary>{requirement.id} · {(result?.gap ?? gap).replaceAll("_", " ")}{result?.execution && " · " + result.execution.phase}</summary>
        <p>{requirement.scope.environment} / {requirement.scope.project} · {requirement.intent}</p>
        <p>Source gap: {gap}. Action: {action}.</p>
        {run.acquisition?.map(packet => {
          const requests = packet.rows.filter(row => row.requirement === requirement.id || packet.node === requirement.id);
          if (!requests.length) return null;
          return <details key={packet.scope}><summary>{packet.origin} · {packet.offering} · {requests.length} authority requests</summary>
            <ul>{requests.map(row => <li key={row.id}>{row.id}: {row.resolution} · {row.next}</li>)}</ul>
          </details>;
        })}
        {requirement.authorization && <p>Authority required: {requirement.authorization}</p>}
        <p>Target authority: {requirement.authority.ref} ({requirement.authority.status}). Acceptance: {requirement.acceptance}.</p>
        <p>Adapter: {requirement.operation.kind} · {requirement.operation.ref}. Prerequisites: {requirement.dependsOn.join(", ") || "None"}.</p>
        {duplicateClaims && <p>Multiple source claims recorded; no duplicate implementation is created for this requirement.</p>}
        {sourceEvidence.map(fact => <p key={fact.id}>{fact.detail} · {fact.provenance.ref} (supplied {fact.provenance.status})</p>)}
        {result ? <p>{result.evidence} {result.ref && <code>{result.ref}</code>}</p> : <p>Awaiting checkpoint.</p>}
        {result?.execution && <p>Execution target: {result.execution.target} · {result.execution.adapter}.
          {result.execution.workflowId && <> Workflow <code>{result.execution.workflowId}</code>.</>}
          {result.execution.executionId && <> Execution <code>{result.execution.executionId}</code>.</>}</p>}
        {result?.artifacts?.map(item => <p key={item.output}>{item.capability} · {item.projectId} / {item.output} · Review {item.reviewId} · SHA-256 <code>{item.digest}</code></p>)}
        {result?.intake && <section aria-label="Private supply assessment">
          <h4>{result.intake.origin.project} / {result.intake.offering} · {result.intake.supply.version}</h4>
          <p>WP003 {result.intake.qualification} · Founder release: {result.intake.release}. References grant no rights.</p>
          <p>SHA-256 <code>{result.intake.supply.digest}</code></p>
          <p>Declared scope: {result.intake.supply.territory} · {result.intake.supply.usage} · {result.intake.supply.channel} · {result.intake.supply.delivery}</p>
          <ul>{result.intake.gates.map(gate => <li key={gate.gate}>{gate.gate}: {gate.evidence} · {gate.role} · WP003 {gate.disposition}</li>)}</ul>
          <ol>{result.intake.stages.map(stage => <li key={stage.stage}>{stage.stage}: {stage.status} · {stage.authority} · {stage.prerequisite}
            {stage.blockers?.length > 1 && <span> ({stage.blockers.join("; ")})</span>}</li>)}</ol>
        </section>}
        {result?.deliveryAudit && <ol aria-label="Synthetic delivery audit">{result.deliveryAudit.map((event, index) => <li key={index}>{event}</li>)}</ol>}
        {!result?.intake && result?.commercial && <p>{result.commercial.offering} · {result.commercial.outputKind} · {
          result.commercial.stages.map(item => item.stage + ": " + item.status).join(" · ")}</p>}
      </details>)}
    </section>}
  </details>;
}
