import { investigationPlan, miiPlan } from "../../../../icvs/project-plan";
import { MAX_LAYER, type MaxLayerFormat } from "../../../../icvs/max-layer";
import { api } from "./client";
import { gamesProjectPlan } from "../../../../icvs/games-project-plan";
export interface ProjectSummary { id:string; name:string; module:string; status:string; actor:string }
export interface ProjectStep { id:string; stepKey:string; name:string; capability:string; icvId:string; workflowId:string; assignmentId:string; status:string; attempts:number; failureCode:string|null; resultId:string|null; summary:string|null; payload:Record<string,unknown>|null }
export interface Project extends ProjectSummary { correlationId?: string; discovery?: { template: typeof MAX_LAYER; idea: string; format: MaxLayerFormat }; factoryHandoff: {productId:string;createdAt:string}|null; steps:ProjectStep[]; dependencies:Array<{stepKey:string;dependsOn:string}>; events:Array<{id:string;stepId:string|null;eventType:string;details?:Record<string,unknown>;actor:string;createdAt:string;correlationId:string}> }
export const listProjects = (cursor: string | null, signal?: AbortSignal, conversationId?: string, excludeCancelled = false) => {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (conversationId) params.set("conversationId", conversationId);
  if (excludeCancelled) params.set("excludeCancelled", "true");
  return api<{items:ProjectSummary[];hasMore:boolean;nextCursor:string|null}>(`/api/projects${params.size ? `?${params}` : ""}`, {signal});
};
export const getProject = (id:string,signal?:AbortSignal) => api<Project>(`/api/projects/${encodeURIComponent(id)}`,{signal});
export function createMiiProject(name: string, module: string, key: string) {
  return api<Project>("/api/projects", { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify(miiPlan(name, module)) });
}
export function createProject(name: string, module: string, key: string, investigation = false) {
  const plan = investigationPlan(name, module);
  if (!investigation) plan.steps.push(
    { key: "writing", name: `Write ${name}`, capability: "writing", dependsOn: ["analysis"] },
    { key: "review", name: `Review ${name}`, capability: "review", dependsOn: ["writing"] },
  );
  return api<Project>("/api/projects", { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify(plan) });
}
export const startProject = (id:string,key:string) => api<Project>(`/api/projects/${encodeURIComponent(id)}/start`,{method:"POST",headers:{"Idempotency-Key":key},body:"{}"});
export const reviewProject = (id:string,stepId:string|null,reason:string,key:string,decision:"approved"|"rejected"="approved") => api<Project>(`/api/projects/${encodeURIComponent(id)}${stepId ? `/steps/${encodeURIComponent(stepId)}` : ""}/review`,{method:"POST",headers:{"Idempotency-Key":key},body:JSON.stringify({reason,decision})});

export const cancelProject = (id:string,reason:string,key:string) => api<Project>(`/api/projects/${encodeURIComponent(id)}/cancel`,{method:"POST",headers:{"Idempotency-Key":key},body:JSON.stringify({reason})});

export const retryProjectStep = (id:string,stepId:string,reason:string,key:string) => api<Project>(`/api/projects/${encodeURIComponent(id)}/steps/${encodeURIComponent(stepId)}/retry`,{method:"POST",headers:{"Idempotency-Key":key},body:JSON.stringify({reason})});

export const handoffProjectToFactory = (id:string,name:string,description:string,key:string) => api<{projectId:string;productId:string;replayed:boolean}>(`/api/projects/${encodeURIComponent(id)}/factory-handoff`,{method:"POST",headers:{"Idempotency-Key":key},body:JSON.stringify({name,description})});

export const createGamesProject = (name:string,key:string) => api<Project>("/api/projects",{method:"POST",headers:{"Idempotency-Key":key},body:JSON.stringify(gamesProjectPlan(name))});

export const createMaxLayerProject = (name:string,idea:string,format:MaxLayerFormat,key:string,conversationId?:string) =>
  api<Project>("/api/projects",{method:"POST",headers:{"Idempotency-Key":key},body:JSON.stringify({template:MAX_LAYER,name,idea,format,conversationId})});
