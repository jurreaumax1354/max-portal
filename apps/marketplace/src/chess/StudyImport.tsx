import { useState } from "react";
import type { Chess } from "chess.js";
import { readStudy } from "./study";

export default function StudyImport({
  open,
}: {
  open: (game: Chess) => boolean;
}) {
  const [format, setFormat] = useState<"PGN" | "FEN">("PGN");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  return (
    <details className="study-import">
      <summary>Import a game or position</summary>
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
        <label>
          Arena record
          <textarea
            required
            rows={4}
            maxLength={100000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              format === "PGN"
                ? "1. e4 e5 2. Nf3 Nc6 *"
                : "Paste a position in FEN notation"
            }
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit">Open study</button>
      </form>
    </details>
  );
}
