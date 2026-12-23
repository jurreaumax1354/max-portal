import { useCallback, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../../../pages/src/hooks/useApi";
import { useTabDraft } from "../../../pages/src/hooks/useTabDraft";
import { request } from "../api";
import { STUDIO_TRANSFER_KEY } from "./ArtStudio";

type Submission = { id: string; title: string; status: string; reviewNote: string | null; fileName: string; priceMinor: number };
const load = (signal: AbortSignal) => request<{ items: Submission[]; uploadsEnabled: boolean }>("/api/seller/submissions", { signal });
const loadAccount = (signal: AbortSignal) => request<{ id: string; name: string }>("/api/account", { signal });
type SellerDraft = { title: string; summary: string; category: string; priceMinor: string; rights: boolean; file: { name: string; content: string } | null; key: string | null };
const emptyDraft: SellerDraft = { title: "", summary: "", category: "art", priceMinor: "0", rights: false, file: null, key: null };
function validDraft(value: unknown): value is SellerDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as SellerDraft;
  return typeof draft.title === "string" && draft.title.length <= 120 && typeof draft.summary === "string" && draft.summary.length <= 1000 && ["art", "asset", "game", "app", "media", "course", "framework"].includes(draft.category) && typeof draft.priceMinor === "string" && typeof draft.rights === "boolean" && (draft.key === null || (typeof draft.key === "string" && /^[0-9a-f-]{36}$/i.test(draft.key))) && (draft.file === null || (!!draft.file && typeof draft.file.name === "string" && typeof draft.file.content === "string" && draft.file.content.length <= 175000));
}

function SellerForm({ ownerId, studioArt, discardStudioArt, onComplete }: { ownerId: string; studioArt: string; discardStudioArt(): void; onComplete(): void }) {
  const [draft, setDraft, storageFailed] = useTabDraft(`customer:${ownerId}`, "seller-submission", emptyDraft, validDraft);
  const [busy, setBusy] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const fileRevision = useRef(0);
  const [message, setMessage] = useState("");
  const [fileKey, setFileKey] = useState(0);
  function change(patch: Partial<SellerDraft>) { setDraft(previous => ({ ...previous, ...patch, key: null })); }
  async function chooseFile(file: File | undefined) {
    const revision = ++fileRevision.current;
    if (!file) { setReadingFile(false); change({ file: null }); return; }
    if (file.size > 131072) { setReadingFile(false); change({ file: null }); setMessage("Choose a file up to 128 KiB."); return; }
    change({ file: null }); setReadingFile(true); setMessage("");
    try { const bytes = new Uint8Array(await file.arrayBuffer()); let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte); if (revision === fileRevision.current) change({ file: { name: file.name, content: btoa(binary) } }); }
    catch { if (revision === fileRevision.current) setMessage("Could not read the file."); }
    finally { if (revision === fileRevision.current) setReadingFile(false); }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || readingFile) return;
    const file = draft.file ?? (studioArt ? { name: "max-art.png", content: studioArt } : null);
    if (!file?.content) { setMessage("Choose a file up to 128 KiB."); return; }
    const key = draft.key ?? crypto.randomUUID();
    setDraft(previous => ({ ...previous, file, key }));
    setBusy(true); setMessage("");
    try {
      const response = await request<{ replayed: boolean }>("/api/seller/submissions", {
        method: "POST", headers: { "Idempotency-Key": key },
        body: JSON.stringify({ title: draft.title, summary: draft.summary, category: draft.category, priceMinor: Number(draft.priceMinor), fileName: file.name, contentBase64: file.content, rightsConfirmed: draft.rights }),
      });
      setMessage(response.replayed ? "Your submission was already received." : "Submission received for review.");
      setDraft(emptyDraft); setFileKey(value => value + 1); if (!draft.file) discardStudioArt(); onComplete();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Submission failed"); }
    finally { setBusy(false); }
  }
  return <>
    <form className="stack seller-form" onSubmit={submit}>
      <label>Title <input name="title" value={draft.title} onChange={event => change({ title: event.target.value })} required minLength={2} maxLength={120} /></label>
      <label>Description <textarea name="summary" value={draft.summary} onChange={event => change({ summary: event.target.value })} required minLength={5} maxLength={1000} /></label>
      <label>Category <select name="category" value={draft.category} onChange={event => change({ category: event.target.value })}><option value="art">Art</option><option value="asset">Asset</option><option value="game">Game</option><option value="app">App</option><option value="media">Media</option><option value="course">Course</option><option value="framework">Framework</option></select></label>
      <label>Proposed price in US cents <input name="priceMinor" type="number" min="0" max="1000000" step="1" value={draft.priceMinor} onChange={event => change({ priceMinor: event.target.value })} required /></label>
      <label>File (maximum 128 KiB) <input key={fileKey} type="file" name="file" required={!studioArt && !draft.file} onChange={event => void chooseFile(event.target.files?.[0])} /></label>
      {draft.file && <p>Saved in this tab: {draft.file.name} <button type="button" onClick={() => { fileRevision.current++; setReadingFile(false); change({ file: null }); setFileKey(value => value + 1); }}>Remove file</button></p>}
      {studioArt && !draft.file && <p>Leave the file field empty to use your MAX-ART image, or choose a different file.</p>}
      <label className="seller-rights"><input name="rights" type="checkbox" checked={draft.rights} onChange={event => change({ rights: event.target.checked })} required /> I have the rights to submit this content.</label>
      <button className="primary" disabled={busy || readingFile}>{busy ? "Submitting…" : readingFile ? "Reading file…" : "Submit for review"}</button>
    </form>
    {storageFailed && <p role="alert">Draft recovery is unavailable. Check your submissions before retrying after a reload.</p>}
    {message && <p role="status">{message}</p>}
  </>;
}

export function SellerSubmissions() {
  const state = useApi(useCallback(load, []));
  const [approvedOnly, setApprovedOnly] = useState(false);
  const account = useApi(useCallback(loadAccount, []));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [studioArt, setStudioArt] = useState(() => { try { return sessionStorage.getItem(STUDIO_TRANSFER_KEY) ?? ""; } catch { return ""; } });
  function discardStudioArt() { try { sessionStorage.removeItem(STUDIO_TRANSFER_KEY); } catch { /* Browser storage may be unavailable. */ } setStudioArt(""); }
  return <section className="panel">
    <h1>Sell on MAX</h1><p>Submit a file for review. Submissions are not listed for sale yet.</p>
    {studioArt && <div className="notice">MAX-ART image ready for review. It stays in this browser tab until you submit or remove it. <a className="button" href={`data:image/png;base64,${studioArt}`} download="max-art.png">Download prepared PNG</a>{" "}<button type="button" onClick={() => discardStudioArt()}>Remove prepared image</button></div>}
    {(state.loading || account.loading) && <p>Loading…</p>}
    {(state.error || account.error) && <p>Sign in to manage submissions. <Link to="/account">Open account</Link></p>}
    {state.data && account.data && !state.error && !account.error && <>
      <h2>Seller account · {account.data.name}</h2>
      <ol>
        <li>Submit your own work and confirm distribution rights.</li>
        <li>Check the review decision below. Approval allows a separate publication review.</li>
        <li>Publication does not authorise payouts. No payout account is connected here.</li>
      </ol>
      {!state.data.uploadsEnabled && <p>Seller submissions are not enabled yet.</p>}
      {state.data.uploadsEnabled && <SellerForm key={account.data.id} ownerId={account.data.id} studioArt={studioArt} discardStudioArt={discardStudioArt} onComplete={state.reload} />}
      <h2>Your submissions</h2>{!state.data.items.length && <p>No submissions yet.</p>}
      <label><input type="checkbox" checked={approvedOnly}
        onChange={e => setApprovedOnly(e.target.checked)} /> Approved submissions only</label>
      {approvedOnly && !state.data.items.some(item => item.status === "approved") && <p>No approved submissions in this list.</p>}
      {state.data.items.filter(item => !approvedOnly || item.status === "approved").map(item => <div className="list-row" key={item.id}><span><strong>{item.title}</strong> · {item.fileName} · {item.status}</span>{item.reviewNote && <span>{item.reviewNote}</span>}{item.status !== "withdrawn" && <button disabled={busy} onClick={async () => { setBusy(true); try { await request(`/api/seller/submissions/${item.id}/withdraw`, { method: "POST" }); state.reload(); setMessage("Submission withdrawn and file removed."); } catch (error) { setMessage(error instanceof Error ? error.message : "Withdrawal failed"); } finally { setBusy(false); } }}>Withdraw</button>}</div>)}
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
