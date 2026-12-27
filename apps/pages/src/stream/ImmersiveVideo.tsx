import { useEffect, useState } from "react";
import { PortalVideoPanel } from "./PortalVideoPanel";

function LocalClip() {
  const [clip, setClip] = useState<File>();
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!clip) return;
    const source = URL.createObjectURL(clip);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [clip]);

  return (
    <div className="portal-video">
      {url && !failed ? (
        <video
          key={url}
          src={url}
          aria-label="Local recording"
          className="portal-video__media"
          controls
          playsInline
          preload="metadata"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="portal-video__message">
          {failed && (
            <span role="alert">
              UNAVAILABLE · Cannot play this file. Choose another clip.
            </span>
          )}
          <label>
            Choose video
            <input
              type="file"
              accept="video/*"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                setUrl("");
                setFailed(false);
                setClip(file);
                event.currentTarget.value = "";
              }}
            />
          </label>
          <small>Playback stays on this device.</small>
        </div>
      )}
      {clip && (
        <footer>
          <span>Recorded · {clip.name}</span>
          <button
            type="button"
            onClick={() => {
              setClip(undefined);
              setUrl("");
              setFailed(false);
            }}
          >
            Remove clip
          </button>
        </footer>
      )}
    </div>
  );
}

export function ImmersiveVideo() {
  const [local, setLocal] = useState(false);
  return (
    <section className="immersive-video" aria-label="Video canvas">
      <div className="immersive-video__source">
        <label>
          Source
          <select
            value={local ? "local" : "stream"}
            onChange={(event) => setLocal(event.target.value === "local")}
          >
            <option value="stream">Staff stream</option>
            <option value="local">Local clip</option>
          </select>
        </label>
      </div>
      {local ? <LocalClip /> : <PortalVideoPanel />}
    </section>
  );
}
