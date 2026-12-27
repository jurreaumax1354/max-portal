import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { StreamPlayback } from "./types";
import "./PortalVideoPanel.css";

export function PortalVideoPanel() {
  const [playback, setPlayback] = useState<StreamPlayback | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [nativeHls] = useState(() =>
    Boolean(
      document
        .createElement("video")
        .canPlayType("application/vnd.apple.mpegurl"),
    ),
  );

  useEffect(() => {
    const controller = new AbortController();
    setPlayback(null);
    setError("");
    api<StreamPlayback>("/api/stream/token", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (
          !result?.playbackUrl ||
          !result.playerUrl ||
          !(Date.parse(result.expiresAt) > Date.now())
        ) {
          setError("Playback authorization unavailable.");
          return;
        }
        setPlayback(result);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Secure stream unavailable",
          );
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!playback || error) return;
    // Refresh before this short-lived bearer playback URL expires.
    const timer = window.setTimeout(
      () => setAttempt((value) => value + 1),
      Math.max(10_000, Date.parse(playback.expiresAt) - Date.now() - 60_000),
    );
    return () => window.clearTimeout(timer);
  }, [playback, error]);

  return (
    <section className="portal-video" aria-label="Restricted stream">
      {error ? (
        <div className="portal-video__message" role="alert">
          <p>UNAVAILABLE · {error}</p>
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Retry secure feed
          </button>
        </div>
      ) : !playback ? (
        <div className="portal-video__message" role="status">
          Requesting restricted playback…
        </div>
      ) : nativeHls ? (
        <video
          key={playback.playbackUrl}
          aria-label="Restricted video"
          className="portal-video__media"
          src={playback.playbackUrl}
          autoPlay
          muted
          playsInline
          controls
          onError={() =>
            setError(
              "Stream playback failed or is unavailable on this connection.",
            )
          }
        />
      ) : (
        <iframe
          key={playback.playerUrl}
          className="portal-video__media"
          src={playback.playerUrl}
          title="Restricted Cloudflare Stream playback"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="no-referrer"
        />
      )}
      {playback && !error && (
        <footer>
          <small>
            Access expires at{" "}
            {new Date(playback.expiresAt).toLocaleTimeString()}
          </small>
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Reconnect
          </button>
        </footer>
      )}
    </section>
  );
}
