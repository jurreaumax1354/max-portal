import { SubmissionPreview } from "./SubmissionPreview";
import { useRef, useState } from "react";
import { api } from "../api/client";
import { useTabDraft } from "../hooks/useTabDraft";
import "./owner-upload.css";

type SellerDraft = { title: string; summary: string; category: string; priceMinor: string; rights: boolean; file: { name: string; content: string } | null; key: string | null };
const emptyDraft: SellerDraft = { title: "", summary: "", category: "art", priceMinor: "0", rights: false, file: null, key: null };
function validDraft(value: unknown): value is SellerDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as SellerDraft;
  return typeof draft.title === "string" && draft.title.length <= 120 && typeof draft.summary === "string" && draft.summary.length <= 1000 && ["art", "asset", "game", "app", "media", "course", "framework"].includes(draft.category) && typeof draft.priceMinor === "string" && typeof draft.rights === "boolean" && (draft.key === null || (typeof draft.key === "string" && /^[0-9a-f-]{36}$/i.test(draft.key))) && (draft.file === null || (!!draft.file && typeof draft.file.name === "string" && typeof draft.file.content === "string" && draft.file.content.length <= 175000));
}

export function OwnerUpload({ actorId, onComplete }: { actorId: string; onComplete(): void }) {
  const [draft, setDraft, storageFailed] = useTabDraft(`staff:${actorId}`, "owner-submission", emptyDraft, validDraft);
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
    const file = draft.file;
    if (!file?.content) { setMessage("Choose a file up to 128 KiB."); return; }
    const key = draft.key ?? crypto.randomUUID();
    setDraft(previous => ({ ...previous, file, key }));
    setBusy(true); setMessage("");
    try {
      const response = await api<{ replayed: boolean }>("/api/marketplace/owner-submissions", {
        method: "POST", headers: { "Idempotency-Key": key },
        body: JSON.stringify({ title: draft.title, summary: draft.summary, category: draft.category, priceMinor: Number(draft.priceMinor), fileName: file.name, contentBase64: file.content, rightsConfirmed: draft.rights }),
      });
      setMessage(response.replayed ? "Your submission was already received." : "Submission received for review.");
      setDraft(emptyDraft); setFileKey(value => value + 1); onComplete();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Submission failed"); }
    finally { setBusy(false); }
  }
  return <section className="panel">
    <h2>Owner upload</h2>
    <p>Submit your file for review. It will not be listed for sale yet.</p>
    <form className="owner-upload-form" onSubmit={submit}>
      <fieldset disabled={busy || readingFile}>
      <label>Title <input name="title" value={draft.title} onChange={event => change({ title: event.target.value })} required minLength={2} maxLength={120} /></label>
      <label>Description <textarea name="summary" value={draft.summary} onChange={event => change({ summary: event.target.value })} required minLength={5} maxLength={1000} /></label>
      <label>Category <select name="category" value={draft.category} onChange={event => change({ category: event.target.value })}><option value="art">Art</option><option value="asset">Asset</option><option value="game">Game</option><option value="app">App</option><option value="media">Media</option><option value="course">Course</option><option value="framework">Framework</option></select></label>
      <label>Proposed price in US cents <input name="priceMinor" type="number" min="0" max="1000000" step="1" value={draft.priceMinor} onChange={event => change({ priceMinor: event.target.value })} required /></label>
      <label>File (maximum 128 KiB) <input key={fileKey} type="file" name="file" required={!draft.file} onChange={event => void chooseFile(event.target.files?.[0])} /></label>
      <p className="owner-upload-hint">File names may use letters, numbers, spaces, dots, underscores and hyphens.</p>
      {draft.file && <p>Saved in this tab: {draft.file.name} <button type="button" onClick={() => { fileRevision.current++; setReadingFile(false); change({ file: null }); setFileKey(value => value + 1); }}>Remove file</button></p>}
      {draft.file && <details style={{overflowWrap:"anywhere"}}>
        <summary>Preview draft listing</summary>
        <h3>{draft.title || "Untitled draft"}</h3>
        <p>{draft.summary}</p>
        <p>{draft.category} · Proposed price: USD {(Number(draft.priceMinor)/100).toFixed(2)}</p>
        <SubmissionPreview content={draft.file.content} />
      </details>}
      <label className="seller-rights"><input name="rights" type="checkbox" checked={draft.rights} onChange={event => change({ rights: event.target.checked })} required /> I have the rights to submit this content.</label>
      <button className="primary" disabled={busy || readingFile}>{busy ? "Submitting…" : readingFile ? "Reading file…" : "Submit for review"}</button>
      </fieldset>
    </form>
    {storageFailed && <p role="alert">Draft recovery is unavailable. Check your submissions before retrying after a reload.</p>}
    {message && <p role="status">{message}</p>}
  </section>;
}

