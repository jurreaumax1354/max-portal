export const gridDirections = ["north", "west", "south", "east"] as const;
export type GridDirection = (typeof gridDirections)[number];

// Navigation and previews only. Never interpret a prompt as a saved world operation.
export function realityCommand(text: string) {
  const command = text.trim().toLowerCase();
  const direction = gridDirections.find(
    (value) => command === "move player " + value,
  );
  if (direction) return { target: "player", direction };
  const scene =
    /^(?:show|open|inspect) (player|resident|obstacle|mve|max[ -]physics|max[ -]render|max[ -]virtual|max[ -]sim|max[ -]chess)$/.exec(
      command,
    );
  if (!scene) return null;
  const target = scene[1].replace(" ", "-");
  const views: Record<string, string> = {
    mve: "sources",
    "max-physics": "player",
    "max-render": "player",
    "max-virtual": "saved",
    "max-sim": "scenario",
  };
  return { target: views[target] ?? target };
}
