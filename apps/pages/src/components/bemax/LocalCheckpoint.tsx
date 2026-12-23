import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../../api/client";

import {
  readDestination,
  type Destination,
  type Lookup,
} from "../../../../../contracts/local-checkpoint";

export function LocalCheckpoint() {
  const { search } = useLocation();
  const [target, setTarget] = useState<Destination>();
  const [error, setError] = useState("");
  const [command, setCommand] = useState("");
  const pending = useRef<AbortController | null>(null);
  async function lookup(body: Lookup) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setTarget(undefined);
    setError("");
    try {
      const result = await api<unknown>("/api/local-checkpoint", {
        method: "POST",
        body: JSON.stringify(body),
        signal,
      });
      if (!signal.aborted) setTarget(readDestination(body, result));
    } catch {
      if (!signal.aborted)
        setError(
          "No exact verified page available. Use OPEN PORTAL or OPEN LAST.",
        );
    }
  }
  useEffect(() => {
    const page = new URLSearchParams(search).get("checkpoint");
    setTarget(undefined);
    setError("");
    if (page) void lookup({ page });
    return () => pending.current?.abort();
  }, [search]);
  return (
    <section className="bemax-local-history" aria-label="Local workspace history">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void lookup({ command });
        }}
      >
        <label>
          Workspace command{" "}
          <input
            value={command}
            placeholder="OPEN PORTAL or OPEN LAST"
            onChange={(event) => setCommand(event.target.value)}
          />
        </label>
        <button type="submit">Find destination</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {target && (
        <div style={{ overflowWrap: "anywhere" }}>
          <Link to={target.href}>
            {"page" in target
              ? "Resume verified checkpoint"
              : "Open Portal home"}
          </Link>
          {target.href === "/" && (
            <p>
              <a
                href="https://max-portal.maxjurrreau1350.workers.dev/portal/bemax"
                target="_blank"
                rel="noreferrer"
              >
                Open hosted Portal-OS1
              </a>
            </p>
          )}
          {"output" in target && (
            <>
              <p>{target.output}</p>
              <small>
                Project {target.project} · Node {target.node} · Page{" "}
                {target.page} · Checkpoint {target.checkpoint}
              </small>
              <details>
                <summary>Local evidence</summary>
                <p>
                  Conversation {target.conversation} · Result event{" "}
                  {target.source}
                </p>
                <p>
                  Local replay verified. External custody and live identity
                  linking are unverified.
                </p>
              </details>
            </>
          )}
        </div>
      )}
    </section>
  );
}
