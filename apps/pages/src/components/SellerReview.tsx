import { useCallback, useState } from "react";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { isStringMap, useTabDraft } from "../hooks/useTabDraft";
import { useGovernor } from "../layouts/GovernorLayout";

type Submission = { id: string; title: string; summary: string; category: string; priceMinor: number; fileName: string; fileBytes: number; contentSha256: string; status: string; reviewNote: string | null; source: "seller" | "owner"; ownerId: string | null };

export function SellerReview() {
  const { actorId } = useGovernor();
  const endpoint = (item: Submission) => `/api/marketplace/${item.source === "owner" ? "owner-" : ""}submissions/${item.id}`;
  const load = useCallback((signal?: AbortSignal) => api<{ items: Submission[] }>("/api/marketplace/submissions", { signal }), []);
  const state = useApi(load);
  const [note, setNote, noteFailed] = useTabDraft<Record<string, string>>(`staff:${actorId}`, "seller-review-notes", {}, isStringMap);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function decide(item: Submission, action: "approve" | "reject" | "withdraw") {
    const id = item.id;
    setBusy(true); setMessage("");
    try {
      await api(`${endpoint(item)}/${action}`, { method: "POST", body: JSON.stringify({ note: note[id] ?? "" }) });
      setNote(current => { const next = { ...current }; delete next[id]; return next; }); setMessage(action === "withdraw" ? "Submission withdrawn and file removed." : "Review recorded. This does not publish the listing."); state.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Review failed"); }
    finally { setBusy(false); }
  }
  async function download(item: Submission) {
    const id = item.id;
    setMessage("");
    try {
      const file = await api<{ contentBase64: string }>(`${endpoint(item)}/file`);
      const binary = atob(file.contentBase64);
      const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `submission-${id}.bin`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Download failed"); }
  }
  return <section className="panel">
    <h2>Marketplace submissions</h2>
    <p>Governor review records a decision; it does not publish a listing or enable sales.</p>
    {state.loading && <p>Loading…</p>}
    {state.error && <p role="alert">{state.error}</p>}
    {state.data?.items.length === 0 && <p>No submissions yet.</p>}
    {state.data?.items.map(item => <article key={item.id} className="panel">
      <h3>{item.title} · {item.status}</h3>
      <p>{item.source === "owner" ? "Governor upload" : "Seller submission"}</p>
      <p>{item.summary}</p><p>{item.category} · {item.priceMinor} US cents · {item.fileName} · {item.fileBytes} bytes</p>
      <p>SHA-256: {item.contentSha256}</p>
      {item.status !== "withdrawn" && <button type="button" onClick={() => void download(item)}>Download submission</button>}
      {item.source === "owner" && item.ownerId === actorId && item.status !== "withdrawn" && <button type="button" disabled={busy} onClick={() => void decide(item, "withdraw")}>Withdraw upload</button>}
      {item.status === "pending" ? <div><label>Review note <input value={note[item.id] ?? ""} onChange={e => setNote({ ...note, [item.id]: e.target.value })} maxLength={1000} /></label>{" "}
        <button disabled={busy} onClick={() => void decide(item, "approve")}>Approve for later publication</button>{" "}
        <button disabled={busy} onClick={() => void decide(item, "reject")}>Reject</button></div> : <p>{item.reviewNote}</p>}
    </article>)}
    {message && <p role="status">{message}</p>}
    {noteFailed && <p role="alert">Draft recovery is unavailable in this browser.</p>}
  </section>;
}
