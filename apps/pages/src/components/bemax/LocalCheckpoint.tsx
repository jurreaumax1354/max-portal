import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../../api/client";

type Destination = {
  href: string;
  output?: string;
  page?: string;
  project?: string;
  node?: string;
  checkpoint?: string;
};

export function LocalCheckpoint() {
  const { search } = useLocation();
  const [target, setTarget] = useState<Destination>();
  const [error, setError] = useState("");
  const [command, setCommand] = useState("");
  async function lookup(body: { command:string } | { page:string }, signal?:AbortSignal) {
    setTarget(undefined);
    setError("");
    try {
      const result = await api<Destination>("/api/local-checkpoint", {
        method:"POST",body:JSON.stringify(body),signal,
      });
      if (!signal?.aborted) setTarget(result);
    } catch {
      if (!signal?.aborted) setError("No exact verified page available. Use OPEN PORTAL or OPEN LAST.");
    }
  }
  useEffect(()=>{
    const page = new URLSearchParams(search).get("checkpoint");
    const controller = new AbortController();
    if (page) void lookup({page},controller.signal);
    return ()=>controller.abort();
  },[search]);
  return <section aria-label="Local workspace history">
    <form onSubmit={event=>{event.preventDefault();void lookup({command});}}>
      <label>Workspace command <input value={command} placeholder="OPEN PORTAL or OPEN LAST"
        onChange={event=>setCommand(event.target.value)}/></label>
      <button type="submit">Find destination</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {target && <div style={{overflowWrap:"anywhere"}}>
      <Link to={target.href}>{target.page?"Resume verified checkpoint":"Open Portal home"}</Link>
      {target.href==="/" && <p><a href="https://max-portal.maxjurrreau1350.workers.dev/portal/bemax" target="_blank" rel="noreferrer">Open hosted Portal-OS1</a></p>}
      {target.output && <><p>{target.output}</p><small>Project {target.project} · Node {target.node} · Page {target.page} · Checkpoint {target.checkpoint}</small></>}
    </div>}
  </section>;
}
