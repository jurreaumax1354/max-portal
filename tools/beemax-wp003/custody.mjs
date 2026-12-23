// Runs in the supervisor, outside the workerd isolate. No filesystem binding to workerd.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, link, unlink, open } from "node:fs/promises";
import { join } from "node:path";

export async function custodian(directory, checkpoint = async () => {}) {
  await mkdir(directory, { recursive:true, mode:0o700 });
  return async request => {
    const url = new URL(request.url);
    if (url.origin !== "https://custody.internal" || !/^\/chat-[a-f0-9]{64}-(analysis|review|writing)$/.test(url.pathname))
      return new Response(null,{status:400});
    const key = url.pathname.slice(1);
    const file = join(directory,key+".json");
    const digest = data => createHash("sha256").update(data).digest("hex");
    if (request.method==="POST") {
      const data = await request.text();
      if (data.length>32000) return new Response(null,{status:413});
      const packet = JSON.parse(data);
      if (packet.proposal.id+"-"+packet.host.scope!==key) return new Response(null,{status:409});
      const pending = join(directory,randomUUID()+".pending");
      const handle = await open(pending,"wx",0o600);
      try {
        await handle.writeFile(JSON.stringify({key,received:new Date().toISOString(),sha256:digest(data),data}));
        await handle.sync();
      } finally { await handle.close(); }
      try {
        await checkpoint("transfer");
        await link(pending,file);
        const dir = await open(directory,"r");
        try { await dir.sync(); } finally { await dir.close(); }
      } catch (error) {
        if (error.code==="EEXIST") return new Response(null,{status:409});
        throw error;
      } finally { await unlink(pending); }
    } else if (request.method!=="GET") return new Response(null,{status:405});
    try {
      const record = JSON.parse(await readFile(file,"utf8"));
      if (record.key!==key || digest(record.data)!==record.sha256) throw new Error("Corrupt record");
      return new Response(record.data);
    } catch { return new Response(null,{status:404}); }
  };
}
