import { api } from "../../api/client";
import { useEffect, useRef, useState } from "react";
import { frame, type Sequence } from "../../../../../services/sports-data/twin";
import type { League } from "../../../../../services/sports-data/investigation";
export function Twin({
  league,
  seq,
  film,
  clock,
  seek,
  camera,
  view,
}: {
  league: League;
  seq: Sequence;
  film: string;
  clock: number;
  seek: (n: number) => void;
  camera: string;
  view: (v: string) => void;
}) {
  const [running, play] = useState(false),
    video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!running) return;
    let id = 0;
    const start = performance.now() - clock * 1000;
    function advance(now: number) {
      const t = Math.min(24, (now - start) / 1000);
      seek(t);
      if (t === 24) play(false);
      else id = requestAnimationFrame(advance);
    }
    id = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(id);
  }, [running]);
  const [clip, setClip] = useState("");
  useEffect(() => {
    if (camera !== "Native film" || !film) return;
    let active = true,
      url = "";
    setClip("");
    api<Blob>(film)
      .then((bytes) => {
        if (active) {
          url = URL.createObjectURL(bytes);
          setClip(url);
        }
      })
      .catch(() => {
        if (active) setClip("unavailable");
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [camera, film]);
  const f = frame(league, seq, clock),
    nba = league === "NBA",
    x = (v: number) => 400 + v * 355,
    z = (v: number) => 208 + v * 158;
  const window =
    camera === "Tactical"
      ? "0 0 800 416"
      : camera === "End zone"
        ? `${f.event.side ? 0 : 300} 65 500 260`
        : camera === "Follow"
          ? `${Math.max(0, Math.min(380, x(f.ball.x) - 210))} 90 420 218`
          : "45 23 710 370";
  return (
    <>
      <div className="ri-row">
        <strong>
          {league} • {f.score.join(" : ")}
        </strong>
        <span>
          Possession {f.event.index + 1} · {f.event.player}
        </span>
        <select
          aria-label="Camera"
          value={camera}
          onChange={(e) => {
            play(false);
            view(e.target.value);
          }}
        >
          {[
            "Tactical",
            "Broadcast",
            "Follow",
            "End zone",
            ...(film ? ["Native film"] : []),
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {camera === "Native film" && film ? (
        !clip || clip === "unavailable" ? (
          <p>{clip ? "Film unavailable" : "Checking edition…"}</p>
        ) : (
          <video
            muted
            playsInline
            ref={video}
            src={clip}
            onLoadedMetadata={(e) => (e.currentTarget.currentTime = clock)}
            onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
            controls
          />
        )
      ) : (
        <svg
          aria-label="Synthetic tactical playback"
          viewBox={window}
          style={{ background: "#101f2a" }}
        >
          <defs>
            <pattern
              id="seats"
              width="17"
              height="10"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="4" cy="4" r="3" fill="#3e5765" />
              <circle cx="12" cy="7" r="3" fill="#88685b" />
            </pattern>
          </defs>
          <rect width="800" height="416" fill="url(#seats)" />
          <rect x="25" y="30" width="750" height="356" fill="#0c2331" />
          <rect
            x="45"
            y="50"
            width="710"
            height="316"
            fill={nba ? "#c88e57" : "#1e7654"}
            stroke="white"
            strokeWidth="2"
          />
          {nba ? (
            <g stroke="#fff" fill="none" strokeWidth="2">
              <path d="M400 50V366" />
              <circle cx="400" cy="208" r="42" />
              {[1, -1].map((s) => (
                <g
                  key={s}
                  transform={`translate(${400 - s * 355},208) scale(${s},1)`}
                >
                  <path d="M0 -149 H47 A150 150 0 0 1 47 149 H0" />
                  <rect x="0" y="-55" width="138" height="110" fill="#193b50" />
                  <circle cx="138" r="36" />
                  <circle cx="38" r="9" stroke="#ff703e" strokeWidth="5" />
                </g>
              ))}
            </g>
          ) : (
            Array.from({ length: 11 }, (_, i) => (
              <g
                key={i}
                transform={`translate(${105 + i * 59},0)`}
                stroke="white"
                opacity=".75"
              >
                <path d="M0 50V366" />
                <text y="94" x="6" fill="white">
                  {Math.min(i, 10 - i) * 10}
                </text>
                {[1, 2, 3, 4].map((j) => (
                  <path key={j} d={`M${j * 11.8} 165v8m0 70v8`} />
                ))}
              </g>
            ))
          )}
          {f.actors.map((a, i) => {
            const swing = Math.sin(a.phase) * 9;
            return (
              <g key={i} transform={`translate(${x(a.x)},${z(a.z)})`}>
                <ellipse rx="14" ry="9" opacity=".33" />
                <g transform={`translate(0,${-a.jump * 13})`}>
                  <path
                    stroke="#162738"
                    strokeWidth="6"
                    strokeLinecap="round"
                    d={`M${swing} -10L0 0L${-swing} 10`}
                  />
                  <ellipse
                    rx="9"
                    ry="12"
                    fill={a.side ? "#ff673e" : "#13d5f0"}
                    stroke="white"
                  />
                  <circle
                    cx={a.side ? -3 : 3}
                    r="6"
                    fill={nba ? "#392920" : "#f2f7ff"}
                  />
                </g>
              </g>
            );
          })}
          <circle
            cx={x(f.ball.x)}
            cy={z(f.ball.z) - f.ball.height * 7}
            r="6"
            fill="#ffad26"
            stroke="#251809"
            strokeWidth="2"
          />
        </svg>
      )}
      <div className="ri-row">
        {camera !== "Native film" && (
          <button
            onClick={() => {
              if (clock === 24) seek(0);
              play(!running);
            }}
          >
            {running ? "Pause" : "Play"}
          </button>
        )}
        <input
          aria-label="Timeline"
          type="range"
          min={0}
          max={24}
          step={0.01}
          value={clock}
          onChange={(e) => {
            play(false);
            seek(+e.target.value);
            if (video.current) video.current.currentTime = +e.target.value;
          }}
        />
        <span>{clock.toFixed(1)} / 24s</span>
      </div>
      <small>
        {camera === "Native film"
          ? "Offline CPU film · 12 fps"
          : "Interactive tactical view"}{" "}
        · Synthetic choreography, no player tracking. Six possession cuts.
      </small>
    </>
  );
}
