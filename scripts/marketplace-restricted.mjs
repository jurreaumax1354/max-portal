// Disposable, opt-in preview fixtures. Never imported by a deployed Worker.
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";

export const releaseId = "preview-test-kit";
export const artifact = "MAX Marketplace restricted preview — noncommercial test artifact.\n";
export const digest = createHash("sha256").update(artifact).digest("hex");
const subjects = new Map([["first", "Test Customer A"], ["second", "Test Customer B"], ["unassigned", "Unassigned Test Customer"]]);
const locator = { namespace: "preview", key: "test-kit", generation: "1", version: "preview-v1" };
const hash = value => createHash("sha256").update(value);
const deny = () => new Response(null, { status: 403 });

export async function restrictedFixtures(origin) {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const client = "restricted-preview";
  const secret = randomBytes(32).toString("hex");
  const issuer = origin + "/__preview";
  const redirect = origin + "/account";
  const codes = new Map();
  const grants = ["first", "second"].map(sub => ({
    customer: "customer:" + hash(sub).digest("hex"), environment: "staging",
    project: "MAX-MARKETPLACE", revoked: false, until: Date.now() + 8 * 3600_000,
  }));
  const { outputFiles } = await build({ entryPoints: ["apps/customer-identity/src/index.ts"], bundle: true, write: false, format: "esm" });
  const identity = {
    name: "identity", script: outputFiles[0].text, modules: true, compatibilityDate: "2026-04-01",
    bindings: { OIDC_ISSUER: issuer, OIDC_CLIENT_ID: client, OIDC_CLIENT_SECRET: secret, MARKETPLACE_ORIGIN: origin },
    async outboundService(req) {
      if (req.method === "GET" && req.url === issuer + "/.well-known/openid-configuration")
        return Response.json({ issuer, authorization_endpoint: issuer + "/authorize", token_endpoint: issuer + "/token", jwks_uri: issuer + "/keys" });
      if (req.method === "GET" && req.url === issuer + "/keys")
        return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "local", alg: "RS256" }] });
      if (req.method !== "POST" || req.url !== issuer + "/token") return deny();
      const form = new URLSearchParams(await req.text());
      const code = form.get("code");
      const pending = codes.get(code);
      if (!pending || pending.expires <= Date.now() || form.get("client_id") !== client ||
          form.get("client_secret") !== secret || form.get("redirect_uri") !== redirect ||
          form.get("grant_type") !== "authorization_code" ||
          hash(form.get("code_verifier") ?? "").digest("base64url") !== pending.challenge) return deny();
      codes.delete(code);
      const encode = data => Buffer.from(JSON.stringify(data)).toString("base64url");
      const token = encode({ alg: "RS256", kid: "local" }) + "." + encode({
        iss: issuer, aud: client, sub: pending.subject, name: subjects.get(pending.subject),
        nonce: pending.state, exp: Math.floor(Date.now()/1000) + 60,
      });
      return Response.json({ id_token: token + "." + sign("RSA-SHA256", Buffer.from(token), privateKey).toString("base64url") });
    },
  };
  async function authorize(req) {
    const url = new URL(req.url);
    if (url.origin !== origin || url.pathname !== "/__preview/authorize") return new Response(null, { status: 404 });
    const p = url.searchParams;
    const state = p.get("state");
    const challenge = p.get("code_challenge");
    if (!/^[a-f0-9]{64}$/.test(state ?? "") || p.get("nonce") !== state ||
        challenge !== hash(state).digest("base64url") || p.get("client_id") !== client ||
        p.get("redirect_uri") !== redirect || p.get("response_type") !== "code" ||
        p.get("code_challenge_method") !== "S256") return deny();
    if (req.method === "GET") return new Response(
      '<!doctype html><html lang="en"><meta charset="utf-8"><title>Local test sign-in</title><h1>Local test sign-in</h1><p>Choose a disposable identity. Do not enter personal information.</p><form method="post">' +
      [...subjects].map(([id, name]) => '<button name="subject" value="' + id + '">' + name + '</button>').join(" ") + "</form></html>",
      { headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
    if (req.method !== "POST" || req.headers.get("origin") !== origin) return deny();
    const subject = new URLSearchParams(await req.text()).get("subject");
    if (!subjects.has(subject)) return deny();
    for (const [key, value] of codes) if (value.expires <= Date.now()) codes.delete(key);
    if (codes.size >= 128) return new Response(null, { status: 429 });
    const code = randomBytes(32).toString("hex");
    codes.set(code, { state, challenge, subject, expires: Date.now() + 60_000 });
    const target = new URL(redirect);
    target.search = new URLSearchParams({ code, state }).toString();
    return Response.redirect(target, 303);
  }
  const storage = {
    name: "preview-artifacts", modules: true, compatibilityDate: "2026-04-01",
    bindings: { locator, artifact },
    outboundService: deny,
    script: `export default { async fetch(req, env) {
      if (req.method !== "POST" || req.url !== "https://artifacts.internal/generation")
        return new Response(null, { status: 403 });
      const body = await req.json();
      if (!Object.entries(env.locator).every(([key, value]) => body?.[key] === value))
        return new Response(null, { status: 403 });
      return new Response(env.artifact, { headers: {
        "X-Generation": env.locator.generation, "X-Version": env.locator.version,
      } });
    } };`,
  };
  return { identity, grants, authorize, storage };
}

// Assemble existing CREATE definitions into a fresh in-memory schema. No
// migration history, DROP, ALTER, or pre-existing store is involved.
export async function pilotDefinitions(queries) {
  const base = "apps/worker/d1/proposals/marketplace-pilot/";
  const sql = await Promise.all(["01_attempts.sql", "02_artifacts.sql"].map(name => readFile(base + name, "utf8")));
  const ddl = sql.flatMap(s => s.split("-- statement")).map(s => s.trim().replace(/^(?:--[^\n]*\n\s*)+/, ""));
  if (ddl.filter(s => s === "DROP VIEW marketplace_current_offers;").length !== 1 ||
      queries.filter(s => s.startsWith("CREATE VIEW marketplace_current_offers AS")).length !== 1)
    throw Error("Review the restricted pilot fixture schema");
  const additions = ddl.filter(s => s !== "DROP VIEW marketplace_current_offers;");
  if (additions.some(s => !s.startsWith("CREATE "))) throw Error("Unexpected pilot definition");
  return [...queries.filter(s => !s.startsWith("CREATE VIEW marketplace_current_offers AS")), ...additions];
}

export async function seedRestricted(db) {
  const expiry = Date.now() + 8 * 3600_000;
  await db.batch([
    db.prepare("INSERT INTO marketplace_creators VALUES ('preview-creator','preview-creator','Marketplace test fixture','Noncommercial fixture')"),
    db.prepare("INSERT INTO marketplace_factory_refs VALUES(?,'MAX-GAMES','preview',?,?,'synthetic',1)").bind(releaseId, digest, releaseId),
    db.prepare(`INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref)
      VALUES(?,?,?,'Preview Test Kit','Local noncommercial test data.','game','preview-creator',0,'USD','preview-private',?,'preview-private')`)
      .bind(releaseId, releaseId, releaseId, digest),
    db.prepare("INSERT INTO marketplace_offers VALUES(?,?,1,'eligible',0,?)").bind(releaseId, releaseId, expiry),
    db.prepare(`INSERT INTO marketplace_manifests
      (version,release_id,offer_id,revision,publisher,approval,namespace,object_key,generation,digest,bytes)
      VALUES(?,?,?,1,'preview-creator','fixture-only',?,?,?,?,?)`)
      .bind(locator.version, releaseId, releaseId, locator.namespace, locator.key, locator.generation, digest, Buffer.byteLength(artifact)),
  ]);
}
