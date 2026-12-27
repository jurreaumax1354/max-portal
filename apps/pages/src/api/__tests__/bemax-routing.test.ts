import { resolveWorkspace } from "../../routes/workspaces";
import { describe, expect, it, vi } from "vitest";
import { parseIntent } from "../../bemax/routing/intent-parser";
import { PortalRegistry } from "../../bemax/routing/registry";
import { routePortalIntent } from "../../bemax/routing/portal-router";
import { projectCommand } from "../../bemax/routing/project-command";
import { researchExecutionCommand, researchWorkflowCommand } from "../../bemax/routing/research-command";
import { sportsResponse } from "../../bemax/routing/sports-response";

describe("BEEMAX intent routing", () => {
  it.each(["Forecast Revenue", "Future Marketplace Growth", "Run Projection", "Simulate scenario"])('%s becomes a MAX-SIM intent', (query) => {
    expect(parseIntent(query)).toMatchObject({ type: "simulate", target: "max-sim" });
  });
  it.each([["Open Marketplace", "marketplace"], ["Open Governance", "governance"], ["Open Products", "products"]] as const)("%s resolves to the registered Portal route", (query, target) => {
    const intent = parseIntent(query);
    expect(intent).toMatchObject({ type: "navigate", target });
    expect(PortalRegistry[intent.target as keyof typeof PortalRegistry].path).toMatch(/^\/portal\//);
  });
  it("registers the command destinations used by the HUD", () => {
    expect(PortalRegistry.marketplace.path).toBe("/portal/marketplace");
    expect(PortalRegistry.governance.path).toBe("/portal/governance");
    expect(PortalRegistry.products.path).toBe("/portal/products");
    expect(PortalRegistry["max-sim"].path).toBe("/portal/max-sim");
  });
  it("keeps explicit forecasting navigation distinct from forecasts", () => {
    expect(parseIntent("Open forecasting").target).toBe("forecasting");
    expect(parseIntent("Forecast Revenue").type).toBe("simulate");
  });
  it.each([
    "How do I start my MAX-MEDIA project?",
    "Tell me about future publishing projects.",
    "What does a simulation prove?",
    "What should I show in the portfolio?",
  ])("keeps %s in chat", (query) => {
    expect(parseIntent(query)).toMatchObject({ type: "query" });
  });
  it.each(["max-media", "Open MAX-MEDIA", "open max media", "open max  media"])("opens publishing projects for %s", (query) => {
    expect(parseIntent(query)).toMatchObject({ type: "navigate", target: "max-media" });
    expect(PortalRegistry["max-media"].path).toBe("/portal/mission-control?domain=max-media#projects");
  });
  it("opens the topology page from a command", () => {
    expect(parseIntent("Show topology")).toMatchObject({ type: "navigate", target: "topology" });
    expect(PortalRegistry.topology.path).toBe("/portal/twin");
  });
  it.each([["Open MAX-SPORTS", "max-sports"], ["Go to MAX GAMES", "max-games"], ["Open MAX-CHESS", "max-chess"]] as const)(
    "%s opens the domain workspace",
    (query, target) => {
      expect(parseIntent(query)).toMatchObject({ type: "navigate", target });
      expect(PortalRegistry[target].path).toMatch(/^\/portal\//);
    },
  );
});

it("routes an explicit chess navigation request only to the existing staff desk", () => {
  expect(parseIntent("Show MAX chess")).toMatchObject({ type: "navigate", target: "max-chess" });
  expect(parseIntent("Do not open MAX-CHESS")).toMatchObject({ type: "query" });
  expect(parseIntent("Analyse my MAX-CHESS game")).toMatchObject({ type: "query" });
  expect(PortalRegistry["max-chess"].path).toBe("/portal/domains/max-chess");
  for (const role of ["Governor", "Admin", "Operator", "Read Only"] as const)
    expect(resolveWorkspace("/portal/domains/max-chess", "", role)?.id).toBe("games");
  const navigate = vi.fn();
  expect(routePortalIntent("max-chess", navigate as unknown as Parameters<typeof routePortalIntent>[1])).toBe(true);
  expect(navigate).toHaveBeenCalledWith("/portal/domains/max-chess");
});


it("opens the sports tool only for an explicit create-game command", () => {
  expect(parseIntent("Create a football game.")).toMatchObject({ type: "tool", target: "max-sports" });
  expect(parseIntent("Do not create a football game")).toMatchObject({ type: "query" });
});

it("recognises only explicit research workflow creation requests", () => {
  expect(researchWorkflowCommand('Create a workflow: "Research sportsbook regulations in New York."')).toBe("Research sportsbook regulations in New York.");
  expect(researchWorkflowCommand("Create a research workflow: Sportsbook regulations")).toBe("Sportsbook regulations");
  expect(researchWorkflowCommand("Do not create a workflow: Research regulations")).toBeNull();
  expect(researchWorkflowCommand("Create a workflow: Publish a product")).toBeNull();
  expect(researchWorkflowCommand("Research sportsbook regulations in New York")).toBeNull();
});

it("recognises direct research requests without treating negation as an action", () => {
  expect(researchExecutionCommand('BEEMAX: "Research sportsbook regulations in New York."')).toBe("Research sportsbook regulations in New York.");
  expect(researchExecutionCommand("Research sportsbook regulations in New York")).toBe("Research sportsbook regulations in New York");
  expect(researchExecutionCommand("Do not research sportsbook regulations")).toBeNull();
  expect(researchExecutionCommand("What is research?")).toBeNull();
});

it.each([
  ["Open Mission Control", "mission-control", "/portal/mission-control"],
  ["Open sports mission control", "sports-mission-control", "/portal/domains/max-sports/suite/operations"],
  ["Show Security Center", "security-center", "/governor/security"],
  ["Show Governor Dashboard", "governor-dashboard", "/portal/governor"],
  ["Show ecosystem topology", "architect", "/beemax/architect"],
] as const)("routes %s to the requested workspace", (query, target, path) => {
  expect(parseIntent(query)).toMatchObject({ type: "navigate", target });
  expect(PortalRegistry[target].path).toBe(path);
});


it("requires an explicit domain project command",()=>{
  expect(projectCommand('Create MAX-GAMES project: Project Atlas')).toEqual({name:"Project Atlas",module:"max-games"});
  expect(projectCommand('Create a MAX-SPORTS project: "Research regulations"')).toEqual({name:"Research regulations",module:"max-sport"});
  expect(projectCommand('Do not create MAX-GAMES project: Atlas')).toBeNull();
  expect(projectCommand('Create a project: Atlas')).toBeNull();
});

it("reports the number of classifiable spreads in BEEMAX accuracy results", () => {
  const result = { sampleSize: 3, winAccuracy: 0.5, spreadAccuracy: 0, spreadSampleSize: 0, totalAccuracy: 0.5, meanBrierScore: 0.2 };
  expect(sportsResponse("sports.accuracy", result)).toContain("spread accuracy — (0 graded spreads)");
  expect(sportsResponse("sports.accuracy", { ...result, spreadSampleSize: 2, spreadAccuracy: 0.5 })).toContain("spread accuracy 50.0% (2 graded spreads)");
});

it.each(["MAX-LAYER", "MAX-MEDIA"])("requires an explicit %s discovery command", (domain) => {
  const idea = "Why do communities keep old rituals?";
  expect(projectCommand(`Create ${domain} discovery: ${idea}`)).toMatchObject({ module: "max-media", discoveryIdea: idea });
  expect(projectCommand(`Do not create ${domain} discovery: ${idea}`)).toBeNull();
});

it("requires an explicit named domain and a creation request for a bounded investigation", () => {
  expect(projectCommand("Create MAX-SPORT investigation: Compare sources")).toEqual({
    name: "Compare sources", module: "max-sport", investigation: true,
  });
  for (const input of ["Investigate sales", "Create investigation: News", "Do not create MAX-MEDIA investigation: News", "Create MAX-GAMES investigation: "]) {
    expect(projectCommand(input)).toBeNull();
  }
});

it("resolves every command destination and respects workspace visibility", () => {
  for (const route of Object.values(PortalRegistry)) {
    const url = new URL(route.path, "https://portal.test");
    const resolve = (role: "Governor" | "Operator") => resolveWorkspace(url.pathname, url.search, role, url.hash);
    expect(resolve("Governor"), route.path).toBeDefined();
    if (["governance", "max-media", "mission-control", "architect", "security-center", "governor-dashboard"].includes(route.key))
      expect(resolve("Operator"), route.path).toBeUndefined();
    else expect(resolve("Operator"), route.path).toBeDefined();
  }
});
