/** Safe, bounded packet. Construct it only from the stored plan and Worker records. */
export type Evidence = {
  version: "wp003.sum.v1" | "wp004.area.v1";
  host: { host:string; scope:string; checked:string; lease:string; expiry:number };
  parent?: Evidence;
  transfer?: { id:string; actor:string; decision:string; at:string; resultId:string; eventId:string; requestKey:string };
  proposal: { id: string; conversationId: string; owner: string; request: string; operands: [number, number] };
  approval: { id: string; actor: string; projectId: string; requestKey: string; at: string };
  assignment: { id: string; projectId: string; workflowId: string; stepId: string; icvId: string; state: string; attempts: number };
  receipt: { status: string; requestHash: string; response: {
    projectId: string; stepId: string; workflowId: string; assignmentId: string; icvId: string;
    summary: string; payload: { text: string; model: string; completedBy: string; requiresReview: boolean };
  } };
  result: { id: string; stepId: string; payload: Evidence["receipt"]["response"]["payload"] };
  stored: { eventId: string; projectId: string; stepId: string; resultId: string; at: string };
};

export const model = "wp003-count-crates-v1";
export function taskFor(a: number, b: number) {
  return `Total synthetic crates: ${a} and ${b}`;
}

export const areaModel = "wp004-rectangle-v1";
export const reportRequested = (prompt:string) => /^write a report on /i.test(prompt);
export const transferKey = (parent:Evidence) => (parent.parent ? "write-" : "handoff-")+parent.proposal.id;
export const unitFor = (scope:string) => scope==="writing"?"writer-icv":scope+"-icv";
export function dimensions(prompt:string) {
  const m = prompt.trim().match(/^(?:what(?: is|'s)|write a report on) the area of a (\d{1,3}) by (\d{1,3}) (?:metre|meter) rectangle[?.]?$/i);
  return m && +m[1] && +m[2] ? [+m[1], +m[2]] as [number, number] : null;
}
export function stepFor(prompt:string,a:number,b:number,review=false,write=false) {
  if (!dimensions(prompt)) return {key:"sum",name:taskFor(a,b),capability:"analysis",dependsOn:[]};
  if (write && reportRequested(prompt))
    return {key:"report",name:`Summarize checked area: ${a} by ${b}`,capability:"writing",dependsOn:["check"]};
  return review
    ? {key:"check",name:`Check rectangle area: ${a} by ${b}`,capability:"review",dependsOn:["area"]}
    : {key:"area",name:`Calculate rectangle area: ${a} by ${b}`,capability:"analysis",dependsOn:[]};
}
export function inputsFor(parent?: Evidence) {
  return parent ? [{stepKey:parent.parent?"check":"area",summary:parent.receipt.response.summary,payload:parent.result.payload}] : [];
}

/** Separate verifier: it imports neither the trusted host nor the executor. */
export function replay(e: Evidence): number {
  const { proposal: p, approval: g, assignment: a, receipt: r, result: d, stored: s } = e;
  const ids = [p.id, p.conversationId, p.owner, g.id, g.projectId, a.id, a.workflowId, a.stepId, d.id, s.eventId];
  const values = p.operands;
  const area = dimensions(p.request);
  const expectedModel = area ? areaModel : model;
  const capability = e.parent?.parent ? "writing" : e.parent ? "review" : "analysis";
  const h = e.host;
  const checked = Date.parse(h.checked);
  if (e.version !== (area ? "wp004.area.v1" : "wp003.sum.v1")
    || h.host !== "local-project-icv" || h.scope !== capability
    || !(Date.parse(g.at) <= checked && checked < Date.parse(h.lease) && checked < h.expiry && checked <= Date.parse(s.at))
    || (area && JSON.stringify(area)!==JSON.stringify(values)) || !ids.every(id => typeof id === "string" && id.length > 0)
    || values.length !== 2 || !values.every(v => Number.isInteger(v) && v >= 0 && v <= 999)
    || !p.request || g.actor !== p.owner || g.projectId !== a.projectId || g.requestKey !== "wp003-start-" + p.id
    || !Number.isFinite(Date.parse(g.at)) || !Number.isFinite(Date.parse(s.at)) || Date.parse(g.at) > Date.parse(s.at)
    || a.icvId !== unitFor(capability) || a.attempts !== 1 || a.state !== "completed" || r.status !== "completed"
    || !/^[a-f0-9]{64}$/.test(r.requestHash) || r.response.projectId !== a.projectId
    || r.response.stepId !== a.stepId || r.response.workflowId !== a.workflowId
    || r.response.assignmentId !== a.id || r.response.icvId !== a.icvId
    || d.stepId !== a.stepId || s.projectId !== a.projectId || s.stepId !== a.stepId || s.resultId !== d.id
    || d.payload.text !== r.response.payload.text || d.payload.model !== expectedModel || r.response.payload.model !== expectedModel
    || d.payload.completedBy !== a.icvId || r.response.payload.completedBy !== a.icvId
    || d.payload.requiresReview !== true || r.response.payload.requiresReview !== true) {
    throw new Error("Receipt and result lineage did not match");
  }
  if (e.parent) {
    const t = e.transfer;
    if (!area || !t?.id || !t.eventId || t.actor !== g.actor || t.decision !== "approved"
      || t.requestKey !== transferKey(e.parent) || t.resultId !== e.parent.result.id
      || !(Date.parse(e.parent.stored.at) <= Date.parse(t.at) && Date.parse(t.at) <= checked)
      || (e.parent.parent && (!reportRequested(p.request) || e.parent.parent.parent)) || JSON.stringify(e.parent.proposal)!==JSON.stringify(p)
      || JSON.stringify(e.parent.approval)!==JSON.stringify(g)
      || e.parent.assignment.id===a.id || e.parent.assignment.stepId===a.stepId)
      throw new Error("Handoff lineage did not match");
    const total = replay(e.parent);
    const expected = e.parent.parent
      ? `Report: ${area[0]} by ${area[1]} metres covers ${total} square metres.`
      : `Checked ${total} square metres`;
    if (d.payload.text !== expected) throw new Error("Review mismatch");
    return total;
  }
  if (e.transfer) throw new Error("Unexpected transfer");
  if (area) {
    let total = 0;
    for (let i=0; i<area[0]; i++) total += area[1];
    if (String(total) !== d.payload.text) throw new Error("Area mismatch");
    return total;
  }
  // Recompute by enumeration, independently of the host's direct addition.
  let count = 0;
  for (const group of values) for (let unit = 0; unit < group; unit++) count++;
  if (d.payload.text !== String(count)) throw new Error("Replay did not match the stored count");
  return count;
}
