import { it, expect } from "vitest";
import { projectsApi } from "../src/routes/projects";
import { icvRegistryApi } from "../src/routes/icv-registry";
import { bemaxCommandsApi } from "../src/routes/bemax-commands";
import type { Env } from "../src/types";
import { sha256 } from "../src/access";

// Deliberately omit storage: denial must precede every database operation.
it.each(["Operator", "Admin", "Read Only", "anonymous"])(
  "denies %s office writes and registry reads",
  async (role) => {
    const env = {
      STAFF_CREDENTIALS: JSON.stringify([
        { id: "staff", role, tokenSha256: await sha256("local-test") },
      ]),
    } as Env;
    const headers = new Headers();
    if (role !== "anonymous") headers.set("Authorization", "Bearer local-test");
    const req = (path: string, method = "POST") =>
      new Request("https://portal.test/api/" + path, { headers, method });
    const expected = role === "anonymous" ? 401 : 403;
    expect(
      (await projectsApi(req("projects"), env, {} as ExecutionContext))?.status,
    ).toBe(expected);
    expect(
      (await icvRegistryApi(req("registry/icvs", "GET"), env))?.status,
    ).toBe(expected);
    expect(
      (await bemaxCommandsApi(req("bemax/commands/execute"), env))?.status,
    ).toBe(expected);
  },
);
it("rejects conversational consent even for a Governor", async () => {
  const env = {
    STAFF_CREDENTIALS: JSON.stringify([
      { id: "gov", role: "Governor", tokenSha256: await sha256("local-test") },
    ]),
  } as Env;
  const response = await bemaxCommandsApi(
    new Request("https://portal.test/api/bemax/commands/preview", {
      method: "POST",
      headers: { Authorization: "Bearer local-test" },
      body: JSON.stringify({ command: "I approve" }),
    }),
    env,
  );
  expect(response?.status).toBe(400);
});
