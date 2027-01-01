// The one way to go anywhere in the game (ADR 0200): every Game-node with the
// way into it and out of it, and the spots on a map that a Script goes to.

import type { OpenScreen } from "../../../game/game";
import { FARMING } from "../to-farming";
import { SUMMONING } from "../to-summoning";
import { SUSHI_STATION } from "../to-sushi-station";
import { LEGUMULYTE_LEDGE } from "../to-trader";
import { WEEKLY_BATTLE } from "../to-weekly-battle";
import type { TripDeps, TripEnd } from "../trip";
import { byEscape, type Exit, EXITS } from "./exits";
import {
  ALCHEMY,
  CARDS,
  CODEX,
  CONSTRUCTION,
  ITEMS,
  MAP,
  PLAYERS,
  STORAGE,
} from "./panels";
import { type ExitOf, followWayIn, type WayIn } from "./way-in";

export type GameNodeId = Exclude<OpenScreen["name"], "none">;

/** "none yet": it is recognised and left, but nothing goes there. */
export const GAME_NODES = {
  items: ITEMS,
  map: MAP,
  players: PLAYERS,
  codex: CODEX,
  cards: CARDS,
  storage: STORAGE,
  alchemy: ALCHEMY,
  construction: CONSTRUCTION,
  "sushi station": SUSHI_STATION,
  farming: FARMING,
  summoning: SUMMONING,
  "weekly battle": WEEKLY_BATTLE,
  // By a thing on the World 7 town's map (300).
  research: "none yet",
  minehead: "none yet",
  // By the banner in front of the castle (264).
  emperor: "none yet",
  // By the drone, in the upper part of the World 3 town (100).
  traps: "none yet",
  // By the attacks, from anywhere.
  attacks: "none yet",
  grimoire: "none yet",
  compass: "none yet",
  tesseract: "none yet",
  "trap totals": "none yet",
  // Nobody opens these by themselves.
  afkInfo: "none yet",
  "game menu": "none yet",
} as const satisfies Record<GameNodeId, WayIn | "none yet">;

const SPOTS = { "Legumulyte's ledge": LEGUMULYTE_LEDGE } as const;

/** Where a Script can go. */
export type Destination =
  | {
      [Id in GameNodeId]: (typeof GAME_NODES)[Id] extends WayIn ? Id : never;
    }[GameNodeId]
  | keyof typeof SPOTS;

/** The cards are a tab of the Codex, and the rest closes by Escape alone. */
export const exitOf: ExitOf = ({ screen }) =>
  (EXITS as Partial<Record<OpenScreen["name"], Exit>>)[
    screen?.name ?? "none"
  ] ?? byEscape;

const WAYS = { ...GAME_NODES, ...SPOTS };

export const goTo = (
  deps: TripDeps,
  to: Destination,
  /** Teleports the trip may use up; free ones do not count. */
  options?: { mayUse?: number }
): Promise<TripEnd> => followWayIn(deps, WAYS[to], exitOf, options);
