import { useEffect, useRef, useState } from "react";

type CameraState = "off" | "requesting" | "live" | "unavailable";

function PlayerCamera({ side, name }: { side: "White" | "Black"; name: string }) {
  const [state, setState] = useState<CameraState>("off");
  const [message, setMessage] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef(0);
  const mounted = useRef(false);

  function release() {
    request.current += 1;
    const previous = stream.current;
    stream.current = null;
    try {
      if (video.current) video.current.srcObject = null;
    } catch {
      // A broken media element must not prevent camera tracks being stopped.
    }
    previous?.getTracks().forEach(track => {
      track.onended = null;
      track.stop();
    });
  }

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; release(); };
  }, []);

  async function enable() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage("Camera access is unavailable in this browser.");
      setState("unavailable");
      return;
    }
    const current = ++request.current;
    setMessage("");
    setState("requesting");
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (!mounted.current || request.current !== current) {
        next.getTracks().forEach(track => track.stop());
        return;
      }
      const track = next.getVideoTracks()[0];
      if (!track || track.readyState !== "live") {
        next.getTracks().forEach(item => item.stop());
        setMessage("The camera did not provide a live video track.");
        setState("unavailable");
        return;
      }
      stream.current = next;
      track.onended = () => {
        if (stream.current !== next) return;
        release();
        if (mounted.current) {
          setMessage("The camera disconnected or was stopped.");
          setState("unavailable");
        }
      };
      if (video.current) video.current.srcObject = next;
      setState("live");
    } catch (error) {
      if (!mounted.current || request.current !== current) return;
      release();
      setMessage(error instanceof DOMException && error.name === "NotAllowedError"
        ? "Camera permission was denied. You can continue without video."
        : "Camera unavailable. Check the device and browser permissions.");
      setState("unavailable");
    }
  }

  function stop() {
    release();
    setMessage("");
    setState("off");
  }

  return <article className="chess-camera-card">
    <div className="chess-camera-frame">
      <video ref={video} autoPlay muted playsInline aria-label={`${side} local camera preview`} hidden={state !== "live"}
        onError={() => {
          if (!stream.current) return;
          release();
          setMessage("The camera preview could not be displayed.");
          setState("unavailable");
        }} />
      {state !== "live" && <span aria-hidden="true">{side === "White" ? "♔" : "♚"}</span>}
    </div>
    <div className="chess-camera-copy">
      <span className="chess-small-label">{side} · {state === "live" ? "LIVE LOCAL PREVIEW" : "CAMERA OFF"}</span>
      <h3>{name}</h3>
      <p>Rating and match record not provided.</p>
      {message && <p role="status">{message}</p>}
      {state === "requesting" ? <button type="button" onClick={stop}>Cancel {side} camera request</button> : state === "live"
        ? <button type="button" onClick={stop}>Stop {side} camera</button>
        : <button type="button" onClick={() => void enable()}>Enable {side} camera</button>}
    </div>
  </article>;
}

function UnavailableCamera({ side, name, reason }: { side: "White" | "Black"; name: string; reason: string }) {
  return <article className="chess-camera-card">
    <div className="chess-camera-frame"><span aria-hidden="true">{side === "White" ? "♔" : "♚"}</span></div>
    <div className="chess-camera-copy"><span className="chess-small-label">{side} · CAMERA UNAVAILABLE</span>
      <h3>{name}</h3><p>{reason}</p></div>
  </article>;
}

export default function LocalPlayerCameras({ white, black, available, computer }: { white: string; black: string; available: boolean; computer: boolean }) {
  return <section className="chess-camera-section" aria-label="Local player cameras">
    <div>
      <span className="chess-small-label">PLAYER PRESENTATION / THIS DEVICE</span>
      <h2>At the board.</h2>
      <p>Each preview uses this device’s default camera with your permission. Video stays on this device; remote players and spectators are not connected.</p>
    </div>
    <div className="chess-camera-grid">
      {available ? <PlayerCamera side="White" name={white} /> : <UnavailableCamera side="White" name={white} reason="No player camera is connected to this study or replay." />}
      {!available ? <UnavailableCamera side="Black" name={black} reason="No player camera is connected to this study or replay." />
        : computer ? <UnavailableCamera side="Black" name={black} reason="The local practice opponent has no player camera." />
        : <PlayerCamera side="Black" name={black} />}
    </div>
  </section>;
}
