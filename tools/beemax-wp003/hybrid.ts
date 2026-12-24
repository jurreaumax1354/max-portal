/** Offline contract only. No issuer, consent callback or customer route in the deployed Worker. */
import { jwtVerify } from "jose";
import { customer } from "../../apps/worker/src/customer-auth";
import { activeEntitlement } from "../../apps/worker/src/marketplace-downloads";
import type { Env } from "../../apps/worker/src/types";

const issuer="https://synthetic-connector.invalid";
const audience="urn:max:wp006:local";

export const linkSchema = `CREATE TABLE wp006_links(
  grant_id TEXT PRIMARY KEY, subject TEXT NOT NULL, customer_id TEXT NOT NULL REFERENCES customer_accounts(id),
  linked INTEGER NOT NULL, revoked INTEGER)`;

export function localAccess(env:Env, key:Uint8Array) {
  if (env.ENV!=="wp006-local" || env.ENVIRONMENT!=="staging")
    throw new Error("Only for local synthetic identity trials");

  async function proof(token:string,scope:string) {
    const {payload}=await jwtVerify(token,key,{issuer,audience,algorithms:["HS256"],requiredClaims:["sub","exp","iat"]});
    if (!payload.sub || payload.scope!==scope || typeof payload.grant!=="string" || !payload.grant)
      throw new Error("Invalid grant");
    return {subject:payload.sub,grant:payload.grant,account:payload.account};
  }

  return {
    async link(request:Request, token:string, consent:boolean) {
      const user=await customer(request,env);
      if(!user || consent!==true) return false;
      const principal=await proof(token,"link");
      if (principal.account!==user.id) return false;
      const row=await env.DB.prepare(`INSERT OR IGNORE INTO wp006_links(grant_id,subject,customer_id,linked)
        SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM wp006_links WHERE revoked IS NULL AND (subject=? OR customer_id=?))`)
        .bind(principal.grant,principal.subject,user.id,Date.now(),principal.subject,user.id).run();
      return row.meta.changes===1;
    },
    async unlink(request:Request, grant:string) {
      const user=await customer(request,env);
      if (!user) return false;
      return (await env.DB.prepare("UPDATE wp006_links SET revoked=? WHERE grant_id=? AND customer_id=? AND revoked IS NULL")
        .bind(Date.now(),grant,user.id).run()).meta.changes===1;
    },
    async entitled(path:{direct:Request}|{linked:string},release:string) {
      if ("direct" in path) {
        const user=await customer(path.direct,env);
        return !!user && !!await activeEntitlement(env,user.id,release);
      }
      const {grant,subject}=await proof(path.linked,"entitlements:read");
      const current=()=>env.DB.prepare("SELECT customer_id FROM wp006_links WHERE grant_id=? AND subject=? AND revoked IS NULL")
        .bind(grant,subject).first<string>("customer_id");
      const id=await current();
      return !!id && !!await activeEntitlement(env,id,release) && await current()===id;
    },
  };
}
