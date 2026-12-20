import { rolePolicy } from "../../security/RolePolicy";
import { runScenario } from "./scenario-lab";

// Fixed, public synthetic inputs. No domain data or user-selected model code.
export const modes = Object.freeze([
  Object.freeze({
    id: "control",
    title: "Equal assumptions",
    chanceA: 50,
    chanceB: 50,
  }),
  Object.freeze({
    id: "contrast",
    title: "Unequal assumptions",
    chanceA: 40,
    chanceB: 60,
  }),
]);

export function previewMode(role: string, id: string) {
  if (!rolePolicy(role).canOperateSimulations) throw Error("Governor required");
  const mode = modes.find((item) => item.id === id);
  if (!mode) throw Error("Unknown simulation mode");
  const { chanceA, chanceB } = mode;
  const result = runScenario({ chanceA, chanceB, trials: 1000, seed: 17 });
  if (!result.replayVerified) throw Error("Replay mismatch");
  return { ...result, id, title: mode.title };
}
