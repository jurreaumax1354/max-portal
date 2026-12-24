import { expect, it } from "vitest";
import { rolePolicy } from "../../apps/pages/src/security/RolePolicy";
import { protectPortal, sha256 } from "../../apps/worker/src/access";
import type { Env } from "../../apps/worker/src/types";

it.each(["Governor", "Admin", "Operator", "Read Only"])("matches configured Worker chat access for %s", async role => {
  const token = "synthetic-role-fixture";
  const env = {
    STAFF_CREDENTIALS: JSON.stringify([{ id: "fixture", role, tokenSha256: await sha256(token) }]),
  } as Env;
  for (const [method, path] of [["GET", "conversations"], ["POST", "conversations"], ["POST", "chat"]] as const) {
    const request = new Request("https://portal.example/api/bemax/" + path, {
      method, headers: { Authorization: "Bearer " + token },
    });
    const access = await protectPortal(request, env);
    const allowed = method === "GET" || role === "Governor";
    if (allowed) expect(access).toMatchObject({ role });
    else expect(access).toMatchObject({ status: 403 });
    if (method === "POST") expect(rolePolicy(role).canConverse).toBe(allowed);
  }
});
