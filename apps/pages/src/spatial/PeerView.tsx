import { useCallback, useEffect, useRef, useState } from "react";
import { API_URL } from "../api/client";
import { useGovernor } from "../layouts/GovernorLayout";
import {
  Canvas2DHUDRenderer,
  WebGLHUDRenderer,
  type HUDRenderer,
} from "./renderers";
import {
  SpatialWSManager,
  type SpatialConnectionState,
} from "./SpatialWSManager";
import type { SpatialCursor, SpatialFrame } from "./protocol";

export function PeerView() {
  const { token: sessionToken } = useGovernor();
  const [count, setCount] = useState(0);
  const [pulse, setPulse] = useState(true);
  const pulseEnabled = useRef(true);
  useEffect(() => {
    pulseEnabled.current = pulse;
  }, [pulse]);
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<HUDRenderer | null>(null);
  const peersRef = useRef(new Map<string, SpatialCursor>());
  const [connection, setConnection] =
    useState<SpatialConnectionState>("connecting");
  const [rendererMode, setRendererMode] = useState<"webgl" | "2d">("2d");
  const applyFrame = useCallback((frame: SpatialFrame) => {
    if (frame.type === "peer") {
      peersRef.current.set(frame.id, frame);
      rendererRef.current?.update(frame);
    } else if (frame.type === "leave") {
      peersRef.current.delete(frame.id);
      rendererRef.current?.remove(frame.id);
    }
    setCount(peersRef.current.size);
  }, []);

  useEffect(() => {
    const webglCanvas = webglCanvasRef.current;
    const fallbackCanvas = fallbackCanvasRef.current;
    if (!webglCanvas || !fallbackCanvas) return;
    let disposed = false;
    let active: HUDRenderer | null = null;
    let fallback: Canvas2DHUDRenderer | null = null;
    const size = () => {
      const ratio = window.devicePixelRatio || 1;
      active?.resize(webglCanvas.clientWidth, webglCanvas.clientHeight, ratio);
      fallback?.resize(
        webglCanvas.clientWidth,
        webglCanvas.clientHeight,
        ratio,
      );
    };
    const activateFallback = () => {
      if (disposed || active instanceof Canvas2DHUDRenderer) return;
      active?.dispose();
      fallback ??= new Canvas2DHUDRenderer(fallbackCanvas);
      try {
        fallback.initialize();
        for (const peer of peersRef.current.values()) fallback.update(peer);
        active = fallback;
        rendererRef.current = fallback;
        size();
        setRendererMode("2d");
      } catch (error) {
        console.error("HUD 2D fallback unavailable", error);
      }
    };
    const activateWebGL = () => {
      if (disposed) return;
      const renderer = new WebGLHUDRenderer(webglCanvas);
      try {
        renderer.initialize();
        for (const peer of peersRef.current.values()) renderer.update(peer);
        fallback?.dispose();
        fallback = null;
        active?.dispose();
        active = renderer;
        rendererRef.current = renderer;
        size();
        setRendererMode("webgl");
      } catch (error) {
        renderer.dispose();
        console.info("HUD using 2D fallback", error);
        activateFallback();
      }
    };
    const observer = new ResizeObserver(size);
    observer.observe(webglCanvas);
    const onContextLost = (event: Event) => {
      event.preventDefault();
      activateFallback();
    };
    const onContextRestored = () => activateWebGL();
    webglCanvas.addEventListener("webglcontextlost", onContextLost);
    webglCanvas.addEventListener("webglcontextrestored", onContextRestored);
    window.addEventListener("resize", size);
    activateWebGL();
    if (!active) activateFallback();
    return () => {
      observer.disconnect();
      disposed = true;
      window.removeEventListener("resize", size);
      webglCanvas.removeEventListener("webglcontextlost", onContextLost);
      webglCanvas.removeEventListener(
        "webglcontextrestored",
        onContextRestored,
      );
      active?.dispose();
      if (fallback && fallback !== active) fallback.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!sessionToken) {
      setConnection("unauthorized");
      return;
    }
    const manager = new SpatialWSManager({
      url: API_URL,
      pageUrl: window.location.href,
      token: sessionToken,
      peerId: `hud-${crypto.randomUUID()}`,
      onMessage: applyFrame,
      onStatus: (status) => {
        setConnection(status);
        if (status !== "connected") {
          for (const id of peersRef.current.keys())
            rendererRef.current?.remove(id);
          peersRef.current.clear();
          setCount(0);
        }
      },
    });

    manager.connect();
    const interval = window.setInterval(() => {
      if (!pulseEnabled.current) return;
      manager.sendPosition({
        x: Math.min(1, Math.max(0, 0.5 + Math.sin(Date.now() / 1500) * 0.3)),
        y: Math.min(1, Math.max(0, 0.5 + Math.cos(Date.now() / 2100) * 0.25)),
        mode: "PATH-B Sector 01 Active",
      });
    }, 500);
    return () => {
      window.clearInterval(interval);
      manager.disconnect();
    };
  }, [sessionToken, applyFrame]);

  return (
    <>
      <p role="status">
        {connection === "connected"
          ? "LIVE · Spatial socket"
          : "UNAVAILABLE · " + connection}{" "}
        · {count} peers
      </p>
      <div className="reality-peer">
        <canvas
          ref={webglCanvasRef}
          style={{
            visibility: rendererMode === "webgl" ? "visible" : "hidden",
          }}
        />
        <canvas ref={fallbackCanvasRef} hidden={rendererMode !== "2d"} />
      </div>
      <p>SIMULATED · PATH-B pulse · {rendererMode}</p>
      <button aria-pressed={pulse} onClick={() => setPulse(!pulse)}>
        Toggle Entity Pulse
      </button>
    </>
  );
}
