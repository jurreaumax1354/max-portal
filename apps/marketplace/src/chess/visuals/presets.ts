// Original MAX-CHESS visual recipes. Colour, finish and silhouette are presentation only.
export type Surface = readonly [colour: number, roughness: number, metalness: number];
type Finish = { body: Surface; trim: Surface; accent: Surface };
type Collection = {
  label: string;
  form: "turned" | "stepped" | "carved" | "machined" | "fluted";
  waist: number;
  segments: number;
  bands: number;
  white: Finish;
  black: Finish;
};

export const collections = {
  obsidian: {
    label: "Obsidian & Ivory", form: "turned", waist: 1, segments: 40, bands: 1,
    white: { body: [0xeee4ce, .27, .06], trim: [0xded3b8, .34, .02], accent: [0xc99f60, .34, .45] },
    black: { body: [0x253a42, .24, .28], trim: [0x172629, .30, .08], accent: [0x9c7850, .34, .45] },
  },
  gold: {
    label: "Gold & Black", form: "stepped", waist: .89, segments: 28, bands: 2,
    white: { body: [0xe0ab46, .22, .65], trim: [0xf9d383, .24, .62], accent: [0x8b511f, .29, .58] },
    black: { body: [0x221f25, .24, .36], trim: [0x37323a, .23, .48], accent: [0xe8aa43, .22, .62] },
  },
  walnut: {
    label: "Walnut & Ivory", form: "carved", waist: 1.19, segments: 32, bands: 0,
    white: { body: [0xf8edce, .56, .03], trim: [0xd8ba86, .63, 0], accent: [0xb49161, .62, 0] },
    black: { body: [0x69402d, .48, .02], trim: [0x39261d, .54, 0], accent: [0xaf7650, .52, 0] },
  },
  titanium: {
    label: "Titanium & Silver", form: "machined", waist: .84, segments: 8, bands: 2,
    white: { body: [0xe2ebf1, .29, .65], trim: [0xb0c5d3, .31, .62], accent: [0x467680, .27, .53] },
    black: { body: [0x455263, .31, .65], trim: [0x282f40, .31, .68], accent: [0x72bcc7, .27, .55] },
  },
  royal: {
    label: "Royal Collection", form: "fluted", waist: 1.07, segments: 32, bands: 3,
    white: { body: [0xf5e6c7, .31, .10], trim: [0xcda565, .25, .49], accent: [0x277b76, .24, .39] },
    black: { body: [0x6a304d, .31, .19], trim: [0xd09356, .29, .48], accent: [0x9f303a, .26, .35] },
  },
} as const satisfies Record<string, Collection>;

export const boardFinishes = {
  wood: { label: "Wood", light: [0xe9dfbd, .58, 0], dark: [0x8a6545, .62, 0], inlay: [0x674833, .55, 0] },
  walnut: { label: "Walnut", light: [0xead8b5, .60, 0], dark: [0x604632, .63, 0], inlay: [0x39291f, .55, 0] },
  marble: { label: "Marble", light: [0xe9e1db, .28, .12], dark: [0x4b5161, .27, .15], inlay: [0x273044, .26, .24] },
  graphite: { label: "Graphite", light: [0xafc1c3, .42, .28], dark: [0x394957, .37, .32], inlay: [0x263847, .34, .40] },
  slate: { label: "Slate", light: [0xd5dbd9, .77, 0], dark: [0x465658, .80, 0], inlay: [0x283638, .72, 0] },
} as const satisfies Record<string, { label: string; light: Surface; dark: Surface; inlay: Surface }>;

export type BoardFinish = keyof typeof boardFinishes;
type Environment = {
  label: string;
  description: string;
  board: BoardFinish;
  background: number;
  floor: number;
  frame: number;
  accent: number;
  sky: number;
  bounce: number;
  key: number;
  fill: number;
  rim: number;
  intensity: number;
};

export const environments = {
  dark: {
    label: "Dark Arena", description: "Ivory marble and brass beneath a midnight sky.", board: "marble",
    background: 0x080f20, floor: 0x101c35, frame: 0x293e62, accent: 0xe1b875,
    sky: 0xe4edff, bounce: 0x293651, key: 0xffefd4, fill: 0xbcd5ff, rim: 0xffd49e, intensity: .65,
  },
  chamber: {
    label: "Royal Chamber", description: "Marble, bronze and a circular dais.", board: "marble",
    background: 0x271b2a, floor: 0x262132, frame: 0x4a2935, accent: 0xd6a75d,
    sky: 0xffe1b8, bounce: 0x5e405c, key: 0xffe0b4, fill: 0xdac6fa, rim: 0xffab76, intensity: .75,
  },
  infinity: {
    label: "White Infinity", description: "Cool porcelain light with a low plinth.", board: "marble",
    background: 0xe7edef, floor: 0xd6e0e5, frame: 0x7b8b9c, accent: 0xb2c6ca,
    sky: 0xffffff, bounce: 0x909ea8, key: 0xf6faff, fill: 0xd4e9ff, rim: 0xffffff, intensity: 1.05,
  },
  simulation: {
    label: "Simulation Chamber", description: "Graphite on a cyan instrument grid.", board: "graphite",
    background: 0x101c2a, floor: 0x142230, frame: 0x283b50, accent: 0x59d2d7,
    sky: 0xd2faff, bounce: 0x394c69, key: 0xdffbff, fill: 0x99b9ff, rim: 0x6ddfe3, intensity: .80,
  },
} as const satisfies Record<string, Environment>;

export type BoardAppearance = {
  collection: keyof typeof collections;
  environment: keyof typeof environments;
  finish: BoardFinish | "environment";
};

export const defaultAppearance: BoardAppearance = { collection: "obsidian", environment: "dark", finish: "environment" };
