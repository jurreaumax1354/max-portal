import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const redocly = join(root, "node_modules/@redocly/cli/bin/cli.js");
const source = JSON.parse(execFileSync(process.execPath, [redocly, "bundle", join(root, "openapi/openapi.yaml"), "--ext", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
const selected = {
  "/workflows": ["post"],
  "/workflows/{workflowId}/resolve": ["post"],
  "/workflows/{workflowId}/complete": ["post"],
  "/runtime/workflows/{workflowId}": ["get"],
  "/runtime/workflows/{workflowId}/resolve": ["post"],
  "/runtime/workflows/{workflowId}/complete": ["post"],
  "/runtime/workflows/{workflowId}/start": ["post"],
  "/runtime/private-inventory": ["get"],
  "/assignments": ["post"],
  "/assignments/{assignmentId}": ["get"],
  "/assignments/{assignmentId}/accept": ["post"],
  "/runtime/assignments/{assignmentId}/execute": ["post"],
  "/runtime/assignments/{assignmentId}/result": ["post"],
  "/results/{workflowId}": ["get"],
  "/auth/login": ["post"],
  "/auth/refresh": ["post"],
  "/auth/revoke": ["post"],
};
const paths = {};
for (const [path, methods] of Object.entries(selected)) {
  const item = source.paths[path];
  if (!item) throw new Error(`Missing runtime path: ${path}`);
  paths[path] = { ...(item.parameters ? { parameters: item.parameters } : {}), ...Object.fromEntries(methods.map((method) => [method, item[method]])) };
  if (methods.some((method) => !item[method])) throw new Error(`Missing runtime operation: ${path}`);
}
const components = {};
function includeRefs(value) {
  if (!value || typeof value !== "object") return;
  if (typeof value.$ref === "string") {
    const match = value.$ref.match(/^#\/components\/([^/]+)\/([^/]+)$/);
    if (!match) throw new Error(`Unsupported runtime reference: ${value.$ref}`);
    const [, group, name] = match;
    components[group] ??= {};
    if (!Object.hasOwn(components[group], name)) {
      const component = source.components[group]?.[name];
      if (!component) throw new Error(`Missing runtime component: ${value.$ref}`);
      components[group][name] = structuredClone(component);
      includeRefs(component);
    }
  }
  for (const child of Object.values(value)) includeRefs(child);
}
includeRefs(paths);
components.securitySchemes = { bearerAuth: source.components.securitySchemes.bearerAuth };
function convert30(value) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value.type)) {
    const nonNull = value.type.filter((type) => type !== "null");
    if (nonNull.length !== 1 || nonNull.length === value.type.length) throw new Error("Unsupported 3.1 type union");
    value.type = nonNull[0]; value.nullable = true;
  }
  if (Array.isArray(value.oneOf) && value.oneOf.some((item) => item.type === "null")) {
    const nonNull = value.oneOf.filter((item) => item.type !== "null");
    if (nonNull.length !== 1) throw new Error("Unsupported nullable union");
    delete value.oneOf; value.type = "object"; value.nullable = true; value.allOf = nonNull;
  }
  if (Object.hasOwn(value, "const")) { value.enum = [value.const]; delete value.const; }
  for (const child of Object.values(value)) convert30(child);
}
convert30(paths); convert30(components);
const document = { openapi: "3.0.3", info: { title: "Portal-OS Research Runtime API", version: source.info.version,
  description: "Research runtime demonstration. Demonstrations are automatically checked and contain no research; submitted results require Governor review. Staff supports JWT sessions and legacy opaque credentials." },
  servers: source.servers, security: source.security, tags: source.tags, paths, components };
const tmp = mkdtempSync(join(tmpdir(), "portal-runtime-openapi-"));
try {
  const input = join(tmp, "runtime.json");
  writeFileSync(input, JSON.stringify(document));
  const output = join(root, "dist/openapi/runtime-v1.yaml");
  mkdirSync(join(root, "dist/openapi"), { recursive: true });
  execFileSync(process.execPath, [redocly, "bundle", input, "--output", output], { stdio: "inherit" });
} finally { rmSync(tmp, { recursive: true, force: true }); }
