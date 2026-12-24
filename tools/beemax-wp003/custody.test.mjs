import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, unlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { custodian } from "./custody.mjs";

test("write-once binding rejects replay, overwrite, deletion, corrupt and substituted records",async t=>{
  const dir=await mkdtemp(join(tmpdir(),"wp005-test-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const vault=await custodian(dir);
  const id="chat-"+"a".repeat(64);
  const packet=JSON.stringify({proposal:{id},host:{scope:"review"}});
  const call=(method,body)=>vault(new Request("https://custody.internal/"+id+"-review",{method,body}));
  const path=join(dir,id+"-review.json");
  const attempts=await Promise.all([call("POST",packet),call("POST",packet)]);
  assert.deepEqual(attempts.map(x=>x.status).sort(),[200,409]);
  assert.equal((await call("POST",packet+" ")).status,409);
  assert.equal((await call("DELETE")).status,405);
  assert.equal(await (await call("GET")).text(),packet);
  const record=JSON.parse(await readFile(path,"utf8"));
  for(const change of [{key:id+"-analysis"},{data:packet+"x"}]){
    await writeFile(path,JSON.stringify({...record,...change}));
    assert.equal((await call("GET")).status,404);
  }
  await unlink(path);
  assert.equal((await call("GET")).status,404);
});
