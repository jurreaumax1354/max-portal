import { lazy, type ComponentType } from "react";

export type DistrictProps = {
  show3D: boolean;
  enable3D(): void;
  read(key: string): unknown;
  write(key: string, value: unknown): void;
};

type DistrictDefinition = {
  id: string;
  path: `/world/${string}`;
  title: string;
  description: string;
  hotspot: { color: number; x: number; z: number; shape: "pawn" | "spires" | "pavilion" };
  accessibility: string;
  loading: string;
  capabilities: readonly string[];
  assets: readonly string[];
  loadFailure: string;
};

type DistrictRegistration = DistrictDefinition & (
  | { status: "active"; experience: ComponentType<DistrictProps> }
  | { status: "planned" }
);

/** Version 1 of the local bundled allowlist. Discovery metadata grants no authority. */
export const districts = [
  {
    status: "active", id: "chess", path: "/world/chess", title: "MAX-CHESS", description: "Play in 2D or 3D, explore engine lines and review a game.",
    hotspot: { color: 0xe5c47a, x: -5, z: 0, shape: "pawn" },
    experience: lazy(() => import("../chess/MaxChess")),
    capabilities: ["board", "keyboard", "2d-board", "3d-board", "replay", "local-analysis"], assets: ["procedural:chess-board", "/max-chess.svg"],
    accessibility: "Keyboard and 2D chessboard", loading: "Lazy arena and optional renderer",
    loadFailure: "The arena could not load. Return to the world to choose another destination.",
  },
  {
    status: "active", id: "signal-garden", path: "/world/signal-garden", title: "Signal Garden", description: "Light a constellation of three beacons.",
    hotspot: { color: 0x65c9be, x: 5, z: 0, shape: "spires" },
    experience: lazy(() => import("./GardenDistrict")),
    capabilities: ["beacons", "viewpoints", "keyboard", "control-list"], assets: ["procedural:signal-beacons"],
    accessibility: "Keyboard beacon and viewpoint controls", loading: "Lazy district and optional renderer",
    loadFailure: "The garden could not load. Return to the world to choose another destination.",
  },
  {
    status: "active", id: "commerce", path: "/world/commerce", title: "MAX-COMMERCE", description: "Browse collections and inspect products.",
    hotspot: { color: 0xefbf79, x: 0, z: -6, shape: "pavilion" },
    experience: lazy(() => import("./commerce/CommerceDistrict")),
    capabilities: ["catalog", "inspection", "product-page-handoff"], assets: ["procedural:commerce-hall"],
    accessibility: "Product lists and keyboard inspection", loading: "Lazy hall; paged catalog and optional renderer",
    loadFailure: "The commerce district could not load. Return to the world or browse the Marketplace.",
  },
  {
    status: "active", id: "showroom", path: "/world/showroom", title: "Product Showroom", description: "Explore product displays. Fashion inventory is not available in this preview.",
    hotspot: { color: 0xb9a5ee, x: 0, z: 6, shape: "pavilion" },
    experience: lazy(() => import("./commerce/ShowroomDistrict")),
    capabilities: ["presentation", "collections", "inspection"], assets: ["procedural:showroom-pedestals"],
    accessibility: "Equivalent product lists and grouped controls", loading: "Lazy displays; approved media on demand",
    loadFailure: "The showroom could not load. Return to the world or browse the Marketplace.",
  },
  ...([
    ["games", "MAX-GAMES", "Discover games and approved demos.", "Keyboard catalog and demo controls", "Defer vetted demo assets until intent"],
    ["sports", "MAX-SPORTS", "Explore approved sports stories and replays.", "Replay controls and event text", "Defer licensed replay assets until intent"],
    ["media", "MAX-MEDIA", "Discover approved media and exhibits.", "Captions, transcripts and accessible playback", "Load posters first; opt into media"],
    ["creators", "MAX-CREATORS", "Discover approved creator showcases.", "List navigation and text credits", "Page approved showcases and image derivatives"],
  ] as const).map(([id, title, description, accessibility, loading], index) => ({
    status: "planned" as const, id, path: `/world/${id}` as const, title, description,
    hotspot: { color: 0x999999, x: index, z: 0, shape: "pavilion" as const },
    capabilities: ["planned-discovery"], assets: [], accessibility, loading,
    loadFailure: "This destination is planned. Return to the world to explore an available district.",
  })),
] as const satisfies readonly DistrictRegistration[];

export const activeDistricts = districts.filter(item => item.status === "active");
export const plannedDistricts = districts.filter(item => item.status === "planned");
export type DistrictId = typeof activeDistricts[number]["id"];
export type WorldPose = { position: [number, number, number]; target: [number, number, number] };
export const defaultPose: WorldPose = { position: [0, 12, 20], target: [0, 0, 0] };
