import { fingerprint } from "../sports-data/nfl-comparison.js";
import { parseSportsCommand } from "./commands.js";
export type Session = {
  workspace: string;
  role: "reader" | "analyst";
  entitled: boolean;
  limit: number;
};
// Local capability, created by the host. Text never supplies identity or dispatches a mutation.
export function researchDesk(session: Session) {
  const grant = { ...session };
  let used = 0;
  const audit: {
    workspace: string;
    command: string;
    result: string;
    reference: string;
    used: number;
  }[] = [];
  return {
    history: () => structuredClone(audit),
    route(
      workspace: string,
      text: string,
      reference: string,
      view?: { home: string; away: string; trials: number },
    ) {
      const request = parseSportsCommand(text),
        cmd = request?.toolId ?? "unknown";
      const matched =
        view &&
        request?.input.first === view.away &&
        request.input.second === view.home &&
        Number(request.input.runs) === view.trials;
      const result =
        !workspace ||
        !reference ||
        workspace !== grant.workspace ||
        !grant.entitled ||
        !["reader", "analyst"].includes(grant.role) ||
        !Number.isSafeInteger(grant.limit) ||
        grant.limit < 1
          ? "DENIED"
          : cmd === "unknown"
            ? "DENIED"
            : cmd === "sports.predict"
              ? "GOVERNOR_REQUIRED"
              : cmd === "sports.simulate" && grant.role !== "analyst"
                ? "DENIED"
                : cmd === "sports.simulate" && !matched
                  ? "UNAVAILABLE"
                  : ![
                        "sports.games",
                        "sports.accuracy",
                        "sports.simulate",
                        "sports.limitations",
                      ].includes(cmd)
                    ? "UNAVAILABLE"
                    : used >= grant.limit
                      ? "LIMIT"
                      : "READ_ONLY";
      if (result === "READ_ONLY") used++;
      const receipt = { workspace, command: cmd, result, reference, used };
      audit.push(receipt);
      return {
        ...receipt,
        version: "sports-research-route-v1",
        domain: "MAX-SPORTS",
        executed: false,
        unit: result === "READ_ONLY" ? cmd : null,
      };
    },
  };
}
export async function investigation(
  name: string,
  game: string,
  scenario: string,
  cut: string,
  seed: number,
  branch: string,
) {
  if (!name.trim() || name.length > 80)
    throw Error("Name required (1–80 characters)");
  const body = {
    version: "saved-research-v1",
    name: name.trim(),
    game,
    scenario,
    cut,
    seed,
    branch,
  };
  return { ...body, digest: await fingerprint(body) };
}
