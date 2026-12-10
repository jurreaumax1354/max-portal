import { describe, expect, it } from "vitest";
import { gateway } from "../../../services/api-gateway/src/index";

const services = {
  domains: { async list() { return []; }, async get() { return null; } },
  runtime: { async status() { return Response.json({}); }, async health() { return Response.json({}); } },
  architect: { async topology() { return Response.json({}); } },
};
const call = (path: string, method = "GET") => gateway.fetch(new Request(`https://portal.test${path}`, { method }), { services });

describe("module catalog API", () => {
  it("lists and resolves declared modules without changing catalog values", async () => {
    const list = await (await call("/api/modules")).json();
    expect(list).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "MAX-SIM", availability: "READ_ONLY", usedBy: ["MAX-GAMES"] }),
      expect.objectContaining({ id: "MAX-PHYSICS", availability: "PLANNED" }),
    ]));
    expect(await (await call("/api/modules/max-sim")).json()).toMatchObject({ id: "MAX-SIM" });
    expect((await call("/api/modules/missing")).status).toBe(404);
    expect((await call("/api/modules", "POST")).status).toBe(405);
  });

  it("exposes the canonical sports declaration through both identifiers", async () => {
    const modules = await (await call("/api/modules")).json() as { id: string }[];
    expect(modules.filter((module) => module.id === "max-sports")).toHaveLength(1);
    expect(modules.some((module) => module.id === "max-sport")).toBe(false);
    const canonical = await (await call("/api/modules/max-sports")).json() as { capabilities: string[] };
    const legacy = await (await call("/api/modules/max-sport")).json();
    expect(legacy).toEqual(canonical);
    expect(canonical).toMatchObject({ id: "max-sports", aliases: ["max-sport"], domain: "sports", availability: "PLANNED", governedBy: ["max-governance"], eligibleICVs: ["icv-sports"] });
    expect(canonical.capabilities).toEqual(["simulation", "prediction", "verification", "market-analysis"]);
    expect(await (await call("/api/modules/MAX-SPORTS/capabilities")).json()).toEqual({ id: "max-sports", capabilities: canonical.capabilities, availability: "PLANNED" });
    expect(await (await call("/api/modules/max-sport/capabilities")).json()).toEqual({ id: "max-sports", capabilities: canonical.capabilities, availability: "PLANNED" });
    expect((await call("/api/modules/missing/capabilities")).status).toBe(404);
    expect((await call("/api/modules/max-sports/capabilities", "POST")).status).toBe(405);
  });
});
