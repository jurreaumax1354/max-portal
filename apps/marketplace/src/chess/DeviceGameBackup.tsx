import { Chess } from "chess.js";
import { useState } from "react";

const key = "max-chess:device-save:v1";
const maxRecordLength = 100_000;

// The device save is explicit and independent of the per-tab draft.
function readBackup(raw: string): Chess {
  if (raw.length > maxRecordLength * 2) throw Error("Record too large");
  const record: unknown = JSON.parse(raw);
  if (!record || typeof record !== "object" || Array.isArray(record)) throw Error("Invalid record");
  const { version, pgn, fen } = record as Record<string, unknown>;
  if (version !== 1 || typeof pgn !== "string" || pgn.length > maxRecordLength ||
      typeof fen !== "string") throw Error("Invalid record");
  const game = new Chess();
  game.loadPgn(pgn);
  if (game.fen() !== fen) throw Error("Position mismatch");
  return game;
}

export function DeviceGameBackup({ game, restore }: { game: Chess; restore: (game: Chess) => boolean }) {
  const [message, setMessage] = useState("");

  function save() {
    try {
      const previous = localStorage.getItem(key);
      if (previous !== null && !window.confirm("Replace the existing game saved on this device?")) return;
      const pgn = game.pgn();
      const record = JSON.stringify({ version: 1, pgn, fen: game.fen() });
      // Validate before replacing even a corrupted or older saved record.
      readBackup(record);
      localStorage.setItem(key, record);
      setMessage("Game saved on this device.");
    } catch {
      setMessage("The game could not be saved. Export PGN to keep a copy.");
    }
  }

  function open() {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) { setMessage("No game saved on this device."); return; }
      const game = readBackup(raw);
      if (restore(game)) setMessage("Device game restored.");
    } catch {
      setMessage("The device save could not be read. The current game was not changed.");
    }
  }

  function remove() {
    try {
      if (localStorage.getItem(key) === null) { setMessage("No game saved on this device."); return; }
      if (!window.confirm("Delete the game saved on this device?")) return;
      localStorage.removeItem(key);
      setMessage("Device save deleted.");
    } catch {
      setMessage("The device save could not be deleted.");
    }
  }

  return <details className="study-import">
    <summary>Save or restore on this device</summary>
    <p>One game is saved in this browser until you delete it or browser data is cleared. Other people using this browser may be able to read it. This is not an account or cloud save.</p>
    <button type="button" onClick={save}>Save current game</button>{" "}
    <button type="button" onClick={open}>Restore device save</button>{" "}
    <button type="button" onClick={remove}>Delete device save</button>
    {message && <p role="status">{message}</p>}
  </details>;
}
