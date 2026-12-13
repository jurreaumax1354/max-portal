/** A bounded grammar shared by the BEEMAX prompt and the Worker. */
export type SportsCommand = { toolId: "sports.games" | "sports.nflSlate" | "sports.limitations" | "sports.accuracy" | "sports.highest" | "sports.changes" | "sports.simulate" | "sports.predict"; input: Record<string, string> };
export function parseSportsCommand(value: unknown): SportsCommand | null {
  if (typeof value !== "string" || value.length > 1000) return null;
  const text = value.trim().replace(/[.!?]+$/, "").replace(/’/g, "'");
  let match: RegExpMatchArray | null;
  if (/^show NFL slate$/i.test(text)) return { toolId: "sports.nflSlate", input: {} };
  if (/^show NFL limitations$/i.test(text)) return { toolId: "sports.limitations", input: {} };
  if (/^(?:show|list)(?: me)? (?:current|upcoming|live) (?:sports )?games$/i.test(text)) return { toolId: "sports.games", input: {} };
  if (/^(?:show(?: me)?|what is) (?:my |the )?(?:sports |model |prediction )?accuracy$/i.test(text)) return { toolId: "sports.accuracy", input: {} };
  if ((match = text.match(/^(?:show(?: me)?|what is) (?:today's |the )?(?:highest[- ]confidence) (NFL|NBA) prediction(?: today)?$/i))) return { toolId: "sports.highest", input: { league: match[1]!.toUpperCase() } };
  if (/^(?:what|which) prediction changed most today$/i.test(text)) return { toolId: "sports.changes", input: {} };
  const matchup = "([A-Za-z0-9 .'-]{1,80}?)\\s+(?:vs\\.?|versus|at)\\s+([A-Za-z0-9 .'-]{1,80}?)";
  if ((match = text.match(new RegExp(`^predict ${matchup}$`, "i")))) return { toolId: "sports.predict", input: { first: match[1]!.trim(), second: match[2]!.trim() } };
  if ((match = text.match(new RegExp(`^run ([0-9,]+) simulations? for ${matchup}$`, "i"))) || (match = text.match(new RegExp(`^simulate ${matchup} ([0-9,]+) times$`, "i")))) {
    const runFirst = /^run /i.test(text);
    return { toolId: "sports.simulate", input: { first: match[runFirst ? 2 : 1]!.trim(), second: match[runFirst ? 3 : 2]!.trim(), runs: match[runFirst ? 1 : 3]!.replace(/,/g, "") } };
  }
  return null;
}
