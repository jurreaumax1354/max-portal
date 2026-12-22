import { academyFactoryRegistration, privateFactoryState, academyQualification,
  type AcademyFactoryRow } from "../../../icvs/mii-readiness.js";
import { factoryRegistrationQuery } from "../../../services/factory/registration-query.js";
import { staffIdentity, type StaffIdentity } from "./access.js";
import { readObject } from "./customer-auth.js";
import { allowsUnboundFixture, liveWriter } from "./session-write.js";
import type { Env } from "./types.js";

export const factoryRegistrationPath = "/api/factory/academy-registration";
const academy = { ...academyFactoryRegistration, title: academyQualification.title,
  division: "max-institute", description: "Private WP003 qualification candidate." };
type Registration = { [Key in keyof typeof academy]: string };
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function allowsFactoryRegistration(request: Request, env: Env) {
  return allowsUnboundFixture(env) && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname);
}

export async function readAcademyFactory(db: D1Database) {
  return readPrivateCandidate(db, academy);
}

async function readPrivateCandidate(db: D1Database, registration: Registration) {
  const row = await db.prepare(factoryRegistrationQuery).bind(registration.productId, registration.auditId)
    .first<AcademyFactoryRow>();
  const current = privateFactoryState(row, registration);
  if (current.state === "registered" && registration !== academy) {
    const match = await db.prepare("SELECT id FROM products WHERE id=? AND name=? AND division_id=? AND description=?")
      .bind(registration.productId, registration.title, registration.division, registration.description).first();
    if (!match) return { ...current, state: "conflict" as const };
  }
  return current;
}

export async function registerAcademyFactory(request: Request, env: Env) {
  const actor = await staffIdentity(request, env);
  if (!actor) return json({ error: "Staff sign-in required" }, 401);
  if (actor.role !== "Governor") return json({ error: "Governor permission required" }, 403);
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!allowsFactoryRegistration(request, env))
    return json({ error: "Private candidate registration requires loopback development or test" }, 403);
  try {
    if (Object.keys(await readObject(request, 64)).length) return json({ error: "Use an empty object" }, 400);
  } catch {
    return json({ error: "Use an empty JSON object" }, 400);
  }
  return registerPrivateCandidate(request, env, actor, academy);
}

export async function registerPrivateCandidate(request: Request, env: Env, actor: StaffIdentity, registration: Registration) {
  if (actor.role !== "Governor" || request.method !== "POST" || !allowsFactoryRegistration(request, env))
    return json({ error: "Local Governor required" }, 403);
  const previous = await readPrivateCandidate(env.DB, registration);
  if (previous.state === "registered") return json(previous);
  if (previous.state === "conflict") return json({ error: "Conflicting Factory record; reconcile before registration" }, 409);

  const session = actor.sessionId ?? null;
  try {
    // The existing product and audit are one atomic checkpoint. Never grant,
    // enqueue or invoke Factory automation from this registration.
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO products(id,name,description,division_id,stage,status)
        VALUES (?,?,?,?,'Idea','Paused')`)
        .bind(registration.productId, registration.title, registration.description, registration.division),
      // A dead session makes the non-null audit event fail the whole batch,
      // even if the session expires between the product and audit statements.
      env.DB.prepare(`INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at)
        VALUES (?,CASE WHEN ${liveWriter} THEN ? END,?,'Governor',?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'))`)
        .bind(registration.auditId, session, session, actor.id, registration.eventType, actor.id, registration.productId, registration.details),
    ]);
  } catch {
    if (!await env.DB.prepare(`SELECT ${liveWriter} AS live`).bind(session, session, actor.id).first("live"))
      return json({ error: "Staff session ended" }, 401);
    const current = await readPrivateCandidate(env.DB, registration);
    if (current.state === "registered") return json(current);
    if (current.state === "conflict") return json({ error: "Conflicting Factory record; reconcile before registration" }, 409);
    return json({ error: "Factory registration unavailable" }, 503);
  }
  const current = await readPrivateCandidate(env.DB, registration);
  return current.state === "registered" ? json(current, 201) : json({ error: "Factory registration unavailable" }, 503);
}
