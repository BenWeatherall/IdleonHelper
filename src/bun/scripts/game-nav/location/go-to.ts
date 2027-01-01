// The one way to go anywhere in the game (ADR 0200): every Game-node with the
// way into it and out of it, and the spots on a map that a Script goes to.

import type { OpenScreen } from "../../../game/game";
import { FARMING } from "../to-farming";
import { SUMMONING } from "../to-summoning";
import { MINEHEAD, SUSHI_STATION } from "../to-sushi-station";
import { LEGUMULYTE_LEDGE } from "../to-trader";
import { WEEKLY_BATTLE } from "../to-weekly-battle";
import type { TripDeps, TripEnd } from "../trip";
import { byEscape, type Exit, EXITS } from "./exits";
import { AFK_INFO, GAME_MENU } from "./menu";
import {
  ALCHEMY,
  ATTACKS,
  CARDS,
  CODEX,
  CONSTRUCTION,
  ITEMS,
  MAP,
  PLAYERS,
  STORAGE,
} from "./panels";
import { COMPASS, EAGLE_EYE, GRIMOIRE, TESSERACT } from "./skills";
import { EMPEROR, RESEARCH, TRAP_DRONE } from "./things";
import { type ExitOf, followWayIn, type WayIn } from "./way-in";

export type GameNodeId = Exclude<OpenScreen["name"], "none">;

/** "inside ...": a panel of another one, which is opened first. */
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
  research: RESEARCH,
  minehead: MINEHEAD,
  emperor: EMPEROR,
  "trap drone": TRAP_DRONE,
  // The boxes open from the drone's panel once a critter is chosen there.
  traps: "inside the trap drone",
  attacks: ATTACKS,
  grimoire: GRIMOIRE,
  compass: COMPASS,
  tesseract: TESSERACT,
  "trap totals": EAGLE_EYE,
  "game menu": GAME_MENU,
  afkInfo: AFK_INFO,
} as const satisfies Record<GameNodeId, WayIn | `inside ${string}`>;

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
