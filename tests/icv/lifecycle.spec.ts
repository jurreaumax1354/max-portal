import { ICVMetrics } from '../../apps/worker/src/icvs/runtime/metrics';
import { resolveCapability } from '../../apps/worker/src/icvs/capability-resolver';
import { gatewayTargets } from '../../apps/worker/src/project-icv-gateway';
import { capabilityTargets } from '../../apps/worker/src/project-plan';

import { describe, expect, it } from "vitest";
import { validateAssignmentTransition, validateIcvTransition } from "../../services/icv-registry/transitions";
describe("ICV administrative lifecycle", () => {
  it("permits only the declared transitions", () => {
    for (const [current, next] of [["inactive", "active"], ["active", "suspended"], ["active", "archived"], ["suspended", "active"], ["suspended", "archived"]])
      expect(validateIcvTransition(current!, next!)).toBe(true);
    for (const [current, next] of [["archived", "active"], ["inactive", "suspended"], ["active", "inactive"], ["unknown", "active"]])
      expect(validateIcvTransition(current!, next!)).toBe(false);
  });
  it("requires assignment lifecycle steps and permits a failed retry", () => {
    for (const [current, next] of [["assigned", "accepted"], ["accepted", "running"], ["running", "completed"], ["running", "failed"], ["failed", "assigned"]])
      expect(validateAssignmentTransition(current!, next!)).toBe(true);
    for (const [current, next] of [["assigned", "running"], ["completed", "assigned"], ["unknown", "running"]])
      expect(validateAssignmentTransition(current!, next!)).toBe(false);
  });
});

it('routes research separately and rejects a stale target or role for every project capability',async()=>{
  expect({ ...gatewayTargets, research:'research-icv' }).toEqual(capabilityTargets);
  expect(gatewayTargets).not.toHaveProperty('research');
  for(const [role,id] of Object.entries(capabilityTargets)) {
    const registry={ get:async()=>({id,role,status:'active' as const}),getTarget:async()=>id };
    expect(await resolveCapability(registry,role)).toEqual({icvId:id,capability:role});
    await expect(resolveCapability({...registry,getTarget:async()=>null},role)).rejects.toThrow();
    await expect(resolveCapability({...registry,get:async()=>({id,role:'stale',status:'active'})},role)).rejects.toThrow();
  }
});

it('reports process window loss without crediting another unit',()=>{
  const metrics=new ICVMetrics();
  for(let i=0;i<=2000;i++) metrics.record({icvId:i?'a':'b',taskId:String(i),success:true,durationMs:1,confidence:1});
  expect(metrics.window()).toEqual({retained:2000,evicted:1});
  expect(metrics.forICV('b').executions).toBe(0);
});
