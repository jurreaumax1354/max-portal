import { useEffect, useRef, useState } from "react";
import { HUD_ORIGIN, READY, type position } from "./spatialContract";

export function SharePosition({ snapshot }: { snapshot: ReturnType<typeof position> }) {
  const [peer, setPeer] = useState<Window | null>(null);
  const [status, setStatus] = useState("");
  const publish = useRef<(() => void) | null>(null);
  const latest = useRef(snapshot);
  useEffect(() => {
    latest.current = snapshot;
    publish.current?.();
  }, [snapshot]);

  useEffect(() => {
    if (!peer) return;
    let channel: MessagePort | undefined;
    let sequence = 0;
    const stop = () => { setPeer(null); setStatus("Sharing ended."); };
    const connect = (event: MessageEvent) => {
      if (channel || event.source !== peer || event.origin !== HUD_ORIGIN || event.data !== READY || event.ports.length !== 1) return;
      channel = event.ports[0];
      channel.onmessage = e => { if (e.data === "detach") stop(); };
      publish.current = () => channel?.postMessage({ ...latest.current, sequence: ++sequence });
      publish.current();
      setStatus("Sharing this board with Portal-OS1.");
    };
    window.addEventListener("message", connect);
    window.addEventListener("pagehide", stop);
    const timeout = window.setTimeout(() => { if (!channel) stop(); }, 120000);
    const timer = window.setInterval(() => {
      if (peer.closed) stop();
      else channel?.postMessage("pulse");
    }, 2000);
    return () => {
      window.removeEventListener("message", connect);
      window.removeEventListener("pagehide", stop);
      clearTimeout(timeout);
      clearInterval(timer);
      publish.current = null;
      channel?.postMessage("end");
      channel?.close();
    };
  }, [peer]);

  function openHud() {
    const hud = window.open(`${HUD_ORIGIN}/hud#max-chess`, "_blank");
    setPeer(hud);
    setStatus(hud ? "Waiting for Portal sign-in…" : "HUD blocked. Allow pop-ups to share.");
  }
  return <div className="chess-share">
    <span className="chess-small-label">PORTAL-OS1 · READ ONLY</span>
    <p>Share the board, selection and last move with a staff HUD in a new tab.</p>
    <button type="button" onClick={peer ? () => { setPeer(null); setStatus("Sharing stopped."); } : openHud}>
      {peer ? "Stop sharing" : "Share with Spatial HUD ↗"}
    </button>
    {status && <p role="status">{status}</p>}
  </div>;
}
