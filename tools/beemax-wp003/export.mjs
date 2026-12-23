// Export only the addressed synthetic receipt and its associated conversation lines.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const [, , requestText, destination] = process.argv;
if (!requestText || !destination) throw new Error("Pass the exact synthetic request and an output directory");
const { governor } = JSON.parse(await readFile(join(homedir(), ".beemax-wp003-fixture/credentials.json"), "utf8"));
async function get(path, init) {
  const response = await fetch("http://127.0.0.1:8787" + path, init);
  if (!response.ok) throw new Error(`Local evidence request failed: ${response.status}`);
  return response.json();
}
const { accessToken } = await get("/api/auth/login", {
  method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ credential:governor }),
});
const auth = { headers:{ Authorization:"Bearer " + accessToken } };
const matches = [];
for (const { id } of await get("/api/bemax/conversations",auth)) {
  const history = await get(`/api/bemax/conversations/${id}/messages`,auth);
  if (!history.some(m => m.role === "user" && m.content === requestText)) continue;
  for (const proposal of await get(`/api/local-beemax-wp003/${id}`,auth)) {
    const evidence = proposal.evidence;
    if (proposal.state !== "verified" || evidence?.proposal.request !== requestText || evidence.proposal.conversationId !== id) continue;
    const result = history.find(m => m.role === "assistant" && m.metadata?.proposalId === evidence.proposal.id &&
      m.metadata?.resultId === evidence.result.id && m.metadata?.eventId === evidence.stored.eventId);
    const hash = evidence.proposal.id;
    const thread = history.filter(m => [hash, "reply-" + hash, result?.id].includes(m.id));
    if (!result || result.content !== proposal.message || thread.length !== 3)
      throw new Error("Missing linked durable conversation reply");
    matches.push({ evidence, conversation:{ id, messages:thread } });
  }
}
if (matches.length !== 1) throw new Error("Expected one matching verified synthetic request");
await mkdir(destination,{recursive:true});
const { evidence, conversation } = matches[0];
for (const [file,data] of [["Execution-Receipt.json",evidence],["Conversation-Receipt.json",conversation]])
  await writeFile(join(destination,file),JSON.stringify(data,null,2)+"\n");
console.log("Exported one verified receipt and its three linked messages");
