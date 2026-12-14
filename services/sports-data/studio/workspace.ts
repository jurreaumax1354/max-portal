import { fingerprint } from "../nfl-comparison.js";
import { investigation } from "../../sports-orchestrator/research.js";
import { experiment, decision, type Branch } from "./scenarios.js";
import { freeze, type Archive, type Game } from "./evidence.js";
import { reconstruct, type Tick } from "./operations.js";
import { holdout, type Trial } from "../../sports-accuracy/holdout.js";
export type Source = {
  game: Game;
  cutoff: string;
  archive: Archive;
  events: Tick[];
  trials: Trial[];
  split: string;
  runtime: { storage: string; verified: boolean; id: string };
};
export async function openGame(source: Source, seed: number, branch: Branch) {
  const { archive, game, cutoff, events, trials, split } = source;
  const cut = await freeze(archive, game, cutoff);
  const run = await experiment(cut, seed, 500, branch),
    base = branch === "all" ? run : await experiment(cut, seed, 500, "all");
  const gate = await decision(cut, run);
  const prior = cut.included.find((x) => x.packet.game === events[0]?.game);
  const tape = prior
    ? await reconstruct(prior.packet.game, events, cutoff)
    : null;
  for (const tick of tape?.states ?? []) {
    const period = prior?.packet.segments.find((s) => s.id === tick.id);
    if (
      !period ||
      period.period !== tick.seq ||
      period.points !== tick.points[0] ||
      period.allowed !== tick.points[1] ||
      tick.observed !== prior?.packet.observed
    )
      throw Error("Replay evidence mismatch");
  }
  if (
    trials.some(
      (x) =>
        x.sport !== game.sport ||
        x.teams[0] !== game.home.id ||
        x.teams[1] !== game.away.id ||
        x.game === game.id,
    )
  )
    throw Error("Foreign evaluation cohort");
  const evaluation = await holdout(trials, split, cutoff);
  const body = {
    version: "sports-desk-v1",
    game: game.id,
    source: cut.digest,
    simulation: run.output,
    baseline: base.output,
    gate: gate.id,
    evaluation: evaluation.digest,
    tape: tape?.digest ?? null,
  };
  return {
    cut,
    run,
    base,
    gate,
    tape,
    evaluation,
    digest: await fingerprint(body),
  };
}
export type View = Awaited<ReturnType<typeof openGame>>;
export async function saveView(name: string, v: View) {
  return investigation(
    name,
    v.cut.game.id,
    v.digest,
    v.cut.digest,
    v.run.config.seed,
    v.run.config.branch,
  );
}
export async function restore(sources: Source[], text: string) {
  if (text.length > 4096) throw Error("Reference too large");
  const ref = JSON.parse(text),
    matches = sources.filter((s) => s.game.id === ref.game);
  if (matches.length !== 1) throw Error("Missing or ambiguous game");
  const v = await openGame(matches[0], ref.seed, ref.branch);
  if (
    (await fingerprint(ref)) !==
    (await fingerprint(await saveView(ref.name, v)))
  )
    throw Error("Stale or incompatible evidence, configuration or version");
  return v;
}
