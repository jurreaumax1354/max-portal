import { MAX_ECOSYSTEM_CONTRACT } from "../max-core/contracts/ecosystem";

// Public descriptors only. Registration never grants resource access.
export const globe = {
  cosmos: MAX_ECOSYSTEM_CONTRACT.id,
  platform: "MAX Marketplace",
  cities: {
    chess: { domain: "MAX-GAMES", archetype: "Local player" },
    "signal-garden": { domain: "MAX-IDS", archetype: "Explorer" },
    commerce: { domain: "MAX-COMMERCE", archetype: "Visitor" },
    showroom: { domain: "MAX-COMMERCE", archetype: "Guest viewer" },
  },
} as const;

export type City = keyof typeof globe.cities;
export type PrivatePresence = {
  [K in City]: { city: K; visibility: "self"; archetype: typeof globe.cities[K]["archetype"] }
}[City];

export const chessSpaces = [
  ["Battle Studio", "Replay moves", "studio"],
  ["Academy", "Practise", "academy"],
  ["Tournament", "Organise locally", "tournament"],
  ["Player development", "Review progress", "development"],
] as const;
