/** Safe, bounded packet. Construct it only from the stored plan and Worker records. */
export type Evidence = {
  version: "wp003.sum.v1";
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

/** Separate verifier: it imports neither the trusted host nor the executor. */
export function replay(e: Evidence): number {
  const { proposal: p, approval: g, assignment: a, receipt: r, result: d, stored: s } = e;
  const ids = [p.id, p.conversationId, p.owner, g.id, g.projectId, a.id, a.workflowId, a.stepId, d.id, s.eventId];
  const values = p.operands;
  if (e.version !== "wp003.sum.v1" || !ids.every(id => typeof id === "string" && id.length > 0)
    || values.length !== 2 || !values.every(v => Number.isInteger(v) && v >= 0 && v <= 999)
    || !p.request || g.actor !== p.owner || g.projectId !== a.projectId || g.requestKey !== "wp003-start-" + p.id
    || !Number.isFinite(Date.parse(g.at)) || !Number.isFinite(Date.parse(s.at)) || Date.parse(g.at) > Date.parse(s.at)
    || a.icvId !== "analysis-icv" || a.attempts !== 1 || a.state !== "completed" || r.status !== "completed"
    || !/^[a-f0-9]{64}$/.test(r.requestHash) || r.response.projectId !== a.projectId
    || r.response.stepId !== a.stepId || r.response.workflowId !== a.workflowId
    || r.response.assignmentId !== a.id || r.response.icvId !== a.icvId
    || d.stepId !== a.stepId || s.projectId !== a.projectId || s.stepId !== a.stepId || s.resultId !== d.id
    || d.payload.text !== r.response.payload.text || d.payload.model !== model || r.response.payload.model !== model
    || d.payload.completedBy !== a.icvId || r.response.payload.completedBy !== a.icvId
    || d.payload.requiresReview !== true || r.response.payload.requiresReview !== true) {
    throw new Error("Receipt and result lineage did not match");
  }
  // Recompute by enumeration, independently of the host's direct addition.
  let count = 0;
  for (const group of values) for (let unit = 0; unit < group; unit++) count++;
  if (d.payload.text !== String(count)) throw new Error("Replay did not match the stored count");
  return count;
}
