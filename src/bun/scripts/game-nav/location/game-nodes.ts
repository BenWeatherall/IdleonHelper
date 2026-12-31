// The Game-nodes: each part of the game that opens over a map, and where the
// ways into it start (ADR 0200). What lies inside one is its own business.

import type { LiveWhereabouts, OpenScreen } from "../../../game/game";

export type GameNodeId = Exclude<OpenScreen["name"], "none">;

/** What must hold right before a way in is taken. Attributes, not places. */
export type Needs = {
  auto?: "on" | "off";
  /** The game takes keys, as for a walk. */
  keys?: true;
};

export type Entry = {
  /** The map it starts on, or "anywhere". */
  from: "anywhere" | number;
  by: "bottom bar" | "codex tab" | "quick ref" | "attacks" | "map";
  needs?: Needs;
};

const TOWN_2 = 50;
const TOWN_3 = 100;
const TOWN_6 = 250;
const TOWN_7 = 300;
const EMPERORS_CASTLE = 264;

const anywhere = (by: Entry["by"]): readonly Entry[] => [
  { from: "anywhere", by },
];
const onMap = (from: number, needs: Needs): readonly Entry[] => [
  { from, by: "map", needs },
];

/** The ways into each. One with none is only recognised and left. */
export const GAME_NODES: Readonly<Record<GameNodeId, readonly Entry[]>> = {
  items: anywhere("bottom bar"),
  map: anywhere("bottom bar"),
  players: anywhere("bottom bar"),
  codex: anywhere("bottom bar"),
  attacks: anywhere("bottom bar"),
  cards: anywhere("codex tab"),
  storage: anywhere("quick ref"),
  alchemy: anywhere("quick ref"),
  construction: anywhere("quick ref"),
  grimoire: anywhere("attacks"),
  compass: anywhere("attacks"),
  tesseract: anywhere("attacks"),
  // Eagle Eye.
  "trap totals": anywhere("attacks"),
  "weekly battle": onMap(TOWN_2, { keys: true }),
  farming: onMap(TOWN_6, { keys: true }),
  summoning: onMap(TOWN_6, { keys: true }),
  emperor: onMap(EMPERORS_CASTLE, { keys: true, auto: "off" }),
  // AUTO off in the World 7 town: ADR 0111. The Sushi Station and Minehead
  // each have one more way in, not tried live: docs/game-data/whereabouts.md.
  research: onMap(TOWN_7, { keys: true, auto: "off" }),
  minehead: onMap(TOWN_7, { keys: true, auto: "off" }),
  "sushi station": onMap(TOWN_7, { keys: true, auto: "off" }),
  // By the drone, in the upper part of the town. Its own panel (`MenuType2`
  // 41) has no name in `OpenScreen` yet: it needs one before this is entered.
  traps: onMap(TOWN_3, { keys: true }),
  // Nobody opens these by themselves.
  afkInfo: [],
  "game menu": [],
};

/** The Game-node an open screen belongs to; null on the bare map. */
export const nodeOf = (screen: OpenScreen): GameNodeId | null => {
  if (screen.name === "none") {
    return null;
  }
  return screen.name === "codex" && screen.isCards ? "cards" : screen.name;
};

/** The first need that is known not to hold; null when none is. */
export const unmetNeed = (
  { auto, keys }: Needs,
  at: Pick<LiveWhereabouts, "auto" | "takesKeys">
): "auto" | "keys" | null => {
  if (keys && !at.takesKeys) {
    return "keys";
  }
  return auto !== undefined && at.auto !== null && at.auto !== auto
    ? "auto"
    : null;
};
