import { useEffect, useState } from "react";
import { api } from "../api/client";

export function SubmissionPreview({
  content,
  endpoint,
  digest,
}: {
  content?: string;
  endpoint?: string;
  digest?: string;
}) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<{ hash: string; src?: string }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    async function load() {
      const encoded = endpoint
        ? (
            await api<{ contentBase64: string }>(endpoint, {
              signal: controller.signal,
            })
          ).contentBase64
        : content;
      if (!encoded || encoded.length > 175000) throw Error();
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      if (!bytes.length || bytes.length > 131072) throw Error();
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      if (endpoint && hash !== digest) throw Error();
      const view = new DataView(bytes.buffer);
      const png =
        bytes.length >= 33 &&
        view.getUint32(0) === 0x89504e47 &&
        view.getUint32(4) === 0x0d0a1a0a &&
        view.getUint32(8) === 13 &&
        view.getUint32(12) === 0x49484452 &&
        view.getUint32(16) <= 4096 &&
        view.getUint32(20) <= 4096;
      if (!controller.signal.aborted)
        setPreview({
          hash,
          src: png ? "data:image/png;base64," + encoded : undefined,
        });
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [open, content, endpoint, digest]);
  return (
    <div style={{ overflowWrap: "anywhere" }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setPreview(undefined);
          setFailed(false);
          setOpen(!open);
        }}
      >
        {open ? "Close private preview" : "Preview file privately"}
      </button>
      {open &&
        (failed ? (
          <p role="alert">Preview unavailable. Check the file and retry.</p>
        ) : !preview ? (
          <p role="status">Checking file…</p>
        ) : (
          <>
            <p>SHA-256: {preview.hash}</p>
            {preview.src ? (
              <img
                src={preview.src}
                style={{ maxWidth: "100%", maxHeight: 320 }}
                alt="Private submission preview"
                onError={() => setFailed(true)}
              />
            ) : (
              <p>Inline preview supports PNG images up to 4096 × 4096 only.</p>
            )}
          </>
        ))}
    </div>
  );
}
