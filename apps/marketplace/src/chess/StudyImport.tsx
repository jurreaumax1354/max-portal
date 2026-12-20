import { useId, useState } from "react";
import type { Chess } from "chess.js";
import { readStudy } from "./study";

export default function StudyImport({
  open,
  inspection = false,
}: {
  inspection?: boolean;
  open: (game: Chess) => boolean;
}) {
  const [format, setFormat] = useState<"PGN" | "FEN">("PGN");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const errorId = useId();
  return (
    <details className="study-import">
      <summary>{inspection ? "Inspect a PGN" : "Import a game or position"}</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            const next = readStudy(text, format);
            if (!open(next)) return;
            setError("");
            setText("");
            event.currentTarget.closest("details")?.removeAttribute("open");
          } catch {
            setError(
              `Check the ${format} and enter one legal ${format === "PGN" ? "game with moves" : "position"}.`,
            );
          }
        }}
      >
        {!inspection && <>
        <p>
          Study a copy. Your local game stays in this tab. Opening a study ends
          any active board share.
        </p>
        <label>
          Record type
          <select
            value={format}
            onChange={(e) => {
              setFormat(e.target.value === "PGN" ? "PGN" : "FEN");
              setError("");
            }}
          >
            <option>PGN</option>
            <option>FEN</option>
          </select>
        </label>
        </>}
        <label>
          {inspection ? "Match PGN" : "Arena record"}
          <textarea
            required
            rows={4}
            maxLength={100000}
            value={text}
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => { setText(e.target.value); setError(""); }}
            placeholder={
              format === "PGN"
                ? "1. e4 e5 2. Nf3 Nc6 *"
                : "Paste a position in FEN notation"
            }
          />
        </label>
        {error && <p id={errorId} role="alert">{error}</p>}
        <button type="submit">{inspection ? "Inspect game" : "Open study"}</button>
      </form>
    </details>
  );
}
