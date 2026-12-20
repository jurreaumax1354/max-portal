import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, type ApiError } from "../../api/client";
import { useGovernor } from "../../layouts/GovernorLayout";
import { PortalVideoPanel } from "../../stream/PortalVideoPanel";
import { identify, timing, failure, type Source } from "./source";
import "./workspace.css";

type Entry = { source: Source; id: string; requested: string };
type Observation = {
  at: string;
  seconds: number;
  label: string;
  mode: string;
  frameTime?: number;
};

// Keep only display-safe provenance, never playback URLs, tenant grants or media.
type RecordRow = Pick<
  Source,
  "provider" | "method" | "reference" | "reason" | "status"
> & {
  id: string;
  requested: string;
  loaded: string;
  mode: string;
  marks: Observation[];
};
export default function ReplayWorkspace() {
  const { actorId, role } = useGovernor();
  return <Desk key={actorId + ":" + role} />;
}
function Desk() {
  const [value, setValue] = useState("");
  const [entry, open] = useState<Entry>();
  const [history, setHistory] = useState<RecordRow[]>([]);
  const record = useCallback(
    (row: RecordRow) =>
      setHistory((rows) =>
        [row, ...rows.filter((previous) => previous.id !== row.id)].slice(
          0,
          10,
        ),
      ),
    [],
  );
  function load(source: Source) {
    open({
      source,
      id: crypto.randomUUID(),
      requested: new Date().toISOString(),
    });
    setValue("");
  }
  return (
    <section className="replay-desk page-shell">
      <header>
        <Link to="/portal/domains/max-sports">← MAX-SPORTS</Link>
        <h1>
          Replay<span>.</span>
        </h1>
      </header>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          load(
            identify(
              value,
              location.origin,
              (mime) => !!document.createElement("video").canPlayType(mime),
            ),
          );
        }}
      >
        <label htmlFor="replay-url">Sports video URL</label>
        <div className="replay-entry">
          <input
            type="text"
            inputMode="url"
            spellCheck={false}
            autoComplete="off"
            id="replay-url"
            placeholder="Paste a video, broadcast or MAX link"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <button type="submit" disabled={!value.trim()}>
            Load source
          </button>
        </div>
        <small>
          Load only media you have permission to view here. Use public links
          without credentials or a MAX film reference.
        </small>
      </form>
      {entry ? (
        <Session
          key={entry.id}
          entry={entry}
          record={record}
          retry={() => load(entry.source)}
          close={() => {
            open(undefined);
            setHistory([]);
            setValue("");
          }}
        />
      ) : (
        <div className="replay-stage">
          <div>
            <strong>Ready for a source</strong>
            <p>Direct video · YouTube · Native streams · MAX film</p>
          </div>
        </div>
      )}
      {history.length > 1 && (
        <details>
          <summary>Previous sources · this session</summary>
          {history.slice(1).map((row) => (
            <section key={row.id}>
              <h2>
                {row.provider} · {row.method}
              </h2>
              <p>
                {row.reference} · {row.status} · {row.reason}
              </p>
              <small>
                Requested {row.requested} · {row.mode}{" "}
                {row.loaded && " · Playable " + row.loaded}
              </small>
              {row.marks.map((mark, index) => (
                <p key={index}>
                  {mark.label} · {mark.seconds.toFixed(3)}s · {mark.at}
                  {mark.frameTime !== undefined &&
                    " · frame " + mark.frameTime.toFixed(3) + "s"}
                </p>
              ))}
            </section>
          ))}
        </details>
      )}
    </section>
  );
}

function Session({
  record,
  entry,
  retry,
  close,
}: {
  record: (row: RecordRow) => void;
  entry: Entry;
  retry: () => void;
  close: () => void;
}) {
  const { source, requested } = entry;
  const video = useRef<HTMLVideoElement>(null);
  const film = source.method === "Research film";
  const stream = source.method === "MAX Stream";
  const youtube = source.method === "YouTube player";
  const [clip, setClip] = useState("");
  const [duration, setDuration] = useState(NaN);
  const [clock, setClock] = useState(0);
  const [loaded, setLoaded] = useState("");
  const [message, setMessage] = useState(
    source.playback ? "Loading source…" : "",
  );
  const [issue, setIssue] = useState<ReturnType<typeof failure>>();
  const [access, setAccess] = useState(0);
  const [marks, setMarks] = useState<Observation[]>([]);
  const [note, setNote] = useState("");
  const frame = useRef<number | undefined>(undefined);
  const denied = issue || (access ? failure(access) : undefined);
  const mode = timing(duration, source.liveCandidate);
  const ready = !!loaded && !denied;
  const status =
    denied?.status ??
    (ready && !film && !youtube && !stream ? "EMBED_SUPPORTED" : source.status);
  const reason = denied?.reason ?? source.reason;
  useEffect(() => {
    record({
      id: entry.id,
      requested,
      loaded,
      mode,
      marks,
      provider: source.provider,
      method: source.method,
      reference: source.reference,
      status,
      reason,
    });
  }, [
    entry.id,
    requested,
    loaded,
    mode,
    marks,
    source,
    status,
    reason,
    record,
  ]);
  const media = film ? clip : source.playback;

  useEffect(() => {
    if (!film || !source.playback) return;
    const controller = new AbortController();
    let object = "";
    api<Blob>(source.playback, {
      signal: controller.signal,
      cache: "no-store",
      redirect: "error",
    })
      .then((blob) => {
        if (controller.signal.aborted) return;
        if (!(blob instanceof Blob) || !blob.type.startsWith("video/webm"))
          throw new Error("Unexpected media");
        object = URL.createObjectURL(blob);
        setClip(object);
      })
      .catch((error: ApiError) => {
        if (!controller.signal.aborted) setIssue(failure(error.status));
      });
    return () => {
      controller.abort();
      if (object) URL.revokeObjectURL(object);
    };
  }, [film, source]);

  useEffect(() => {
    if (!source.playback || stream || denied || loaded) return;
    const timer = setTimeout(
      () => setMessage("Still waiting. Check provider access or retry."),
      15000,
    );
    return () => clearTimeout(timer);
  }, [source, stream, loaded, denied]);

  useEffect(() => {
    const player = video.current;
    if (!player?.requestVideoFrameCallback) return;
    let handle = player.requestVideoFrameCallback(capture);
    function capture(_now: number, metadata: VideoFrameCallbackMetadata) {
      frame.current = metadata.mediaTime;
      handle = player!.requestVideoFrameCallback(capture);
    }
    return () => player.cancelVideoFrameCallback(handle);
  }, [media, issue]);

  function bookmark() {
    const player = video.current;
    if (!player || !ready || player.seeking) return;
    const seconds = player.currentTime;
    const frameTime =
      frame.current !== undefined && Math.abs(frame.current - seconds) < 0.15
        ? frame.current
        : undefined;
    setMarks((previous) => [
      ...previous,
      {
        seconds,
        frameTime,
        mode,
        at: new Date().toISOString(),
        label: note.trim() || "Event " + (previous.length + 1),
      },
    ]);
    setNote("");
  }

  return (
    <>
      <div className="replay-meta">
        <strong>{source.provider}</strong>
        <span>{source.method}</span>
        <span>{mode}</span>
      </div>
      <div className="replay-stage">
        {stream ? (
          <PortalVideoPanel onAccess={setAccess} />
        ) : !source.playback || issue ? (
          <div>
            <strong>{status.replaceAll("_", " ")}</strong>
            <p>{denied?.reason ?? source.reason}</p>
          </div>
        ) : youtube ? (
          <iframe
            title="YouTube sports player"
            allowFullScreen
            referrerPolicy="strict-origin"
            src={source.playback}
            onLoad={() =>
              setMessage(
                "Check the player for playback permission. If blocked, open YouTube.",
              )
            }
            onError={() => setIssue(failure())}
          />
        ) : media ? (
          <video
            key={media}
            controls
            playsInline
            preload="metadata"
            ref={video}
            aria-label="Sports playback"
            crossOrigin="anonymous"
            src={media}
            onLoadedMetadata={(e) => {
              setDuration(e.currentTarget.duration);
              setMessage("Metadata loaded · press play");
            }}
            onDurationChange={(e) => setDuration(e.currentTarget.duration)}
            onTimeUpdate={(e) => setClock(e.currentTarget.currentTime)}
            onCanPlay={() => {
              setLoaded((previous) => previous || new Date().toISOString());
              setMessage("Ready");
            }}
            onPlaying={() => setMessage("Playing")}
            onPause={() => setMessage("Paused")}
            onEnded={() => setMessage("Ended")}
            onWaiting={() => setMessage("Buffering…")}
            onStalled={() =>
              setMessage("Transfer stalled · retry if playback stops")
            }
            onEncrypted={(e) => {
              e.currentTarget.pause();
              setIssue({
                status: "DRM_RESTRICTED",
                reason:
                  "Encrypted media requires the provider’s authorized player.",
              });
            }}
            onError={() => setIssue(failure())}
          />
        ) : (
          <p>Checking film access…</p>
        )}
      </div>
      <div className="replay-meta">
        <span className="replay-rights" data-ready={ready}>
          {status}
        </span>
        <span role="status">
          {denied?.reason ?? (stream ? source.reason : message)}
        </span>
        {youtube && !issue && (
          <button
            onClick={() =>
              setIssue({
                status: "EMBED_RESTRICTED",
                reason:
                  "Viewer reported a blocked player. Use YouTube directly.",
              })
            }
          >
            Player blocked
          </button>
        )}
        {source.external && (
          <a href={source.external} target="_blank" rel="noreferrer noopener">
            Open at source ↗
          </a>
        )}
        {source.playback && !stream && <button onClick={retry}>Retry</button>}
        <button onClick={close}>Clear</button>
      </div>
      {source.playback && !denied && <p>{source.reason}</p>}
      {mode.startsWith("Live") && (
        <p>
          Live monitor · current transmission, delay and processing latency
          cannot be confirmed. Media time is not wall time.
        </p>
      )}
      <div className="replay-cards">
        <section>
          <h2>Event log</h2>
          {media && !youtube && !stream && !denied ? (
            <>
              <div className="replay-entry">
                <input
                  value={note}
                  maxLength={160}
                  onChange={(e) => setNote(e.target.value)}
                  aria-label="Observation"
                  placeholder="Player, object or tactical note"
                />
                <button onClick={bookmark} disabled={!ready}>
                  Bookmark {clock.toFixed(2)}s
                </button>
              </div>
            </>
          ) : (
            <p>Native media timing unavailable.</p>
          )}
          <small>
            Manual observations · last ten sources in this workspace. Clear or
            leave to discard.{" "}
          </small>
          {marks.map((mark, i) => (
            <p key={i}>
              <button
                disabled={!ready || mode !== "Recorded"}
                onClick={() => {
                  if (video.current) video.current.currentTime = mark.seconds;
                }}
              >
                {mark.seconds.toFixed(3)}s
              </button>{" "}
              {mark.label} · {mark.at} · {mark.mode}
              {mark.frameTime !== undefined &&
                " · displayed frame " + mark.frameTime.toFixed(3) + "s"}
            </p>
          ))}
        </section>
        <section>
          <h2>Source record</h2>
          <p>{source.reference}</p>
          <small>
            Requested {requested}
            {loaded && (
              <>
                <br />
                Playable {loaded}
              </>
            )}
            <br />
            Session {entry.id}
          </small>
          <p>
            Access: {status} · {source.method}
          </p>
        </section>
      </div>
      <details>
        <summary>MAX intelligence · manual evidence only</summary>
        <p>
          MAX-VISION and MAX-INTELLIGENCE have no verified tracking or tactical
          input for this player. Notes and frame times are references, not
          inferred events.
        </p>
        <p>
          SICM needs reviewed measurements for coherence and pressure. Digital
          Twins require a matching authorized snapshot. Raw media and
          credentials are not sent to ICVs.
        </p>
        <Link to="/portal/max-sim">Inspect recorded MAX-SIM scenarios ↗</Link> ·
        No verified game link or reconstruction from this source.
      </details>
    </>
  );
}
