// The one graph of the game (ADR 0200): every place the helper knows, and every
// edge between them. All of it is there for every trip, so a trip says only
// where it ends: the planner finds the fastest way there from where it starts.

import { townOf, WORLDS } from "../../../../shared/world-map/maps";
import type { LiveWhereabouts, OpenScreen } from "../../../game/game";
import { keepAuto } from "../auto";
import { COST, teleportEdge } from "../town-moves";
import { isOnMap, type TripDeps } from "../trip";
import { byEscape, type Exit, EXITS, mayLeaveMap } from "./exits";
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
  QUICK_REF_TAB,
  STORAGE,
} from "./panels";
import { COMPASS, EAGLE_EYE, GRIMOIRE, TESSERACT, turnPage } from "./skills";
import {
  EMPEROR,
  FARMING,
  RESEARCH,
  SUMMONING,
  TRAP_DRONE,
  WEEKLY_BATTLE,
} from "./things";
import { MINEHEAD, SUSHI_STATION } from "./town-menu";
import { LEGUMULYTE_LEDGE } from "./trader";
import type { Shows, Step, WayIn } from "./way-in";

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

/** Not Game-nodes of their own: a spot on a map, and a tab of the Codex. */
const SPOTS = {
  "Legumulyte's ledge": LEGUMULYTE_LEDGE,
  "quick ref": QUICK_REF_TAB,
} as const;

/** Where a Script can go. */
export type Destination =
  | {
      [Id in GameNodeId]: (typeof GAME_NODES)[Id] extends WayIn ? Id : never;
    }[GameNodeId]
  | keyof typeof SPOTS;

const { traps: _traps, ...withWayIn } = GAME_NODES;
export const PLACES: Record<Destination, WayIn> = { ...withWayIn, ...SPOTS };

const ALL = Object.values(PLACES);

/** What a map shows of its own, when it shows nothing. */
const NOTHING: Required<Shows> = {
  stationButton: null,
  mineheadButton: null,
  desk: null,
  banner: null,
  drone: null,
  farm: null,
  summoningTable: null,
  weeklyBoss: null,
  trader: null,
};

/** The maps worth a teleport, with what each shows: those where something
 *  starts, and the towns, as one can be free from another. Nothing starts on
 *  the rest, so to go by one of them never is faster. */
const MAPS: ReadonlyMap<number, Shows> = ALL.reduce(
  (maps, { from }) =>
    from === "anywhere"
      ? maps
      : maps.set(from.map, { ...maps.get(from.map), ...from.shows }),
  new Map<number, Shows>(
    Array.from({ length: WORLDS }, (_, i) => [townOf(i + 1), {}])
  )
);

/** The bare map after a teleport there: the game closes all that is open. */
const arrivedOn =
  (map: number, shows: Shows) =>
  (at: LiveWhereabouts): LiveWhereabouts => ({
    ...at,
    ...NOTHING,
    ...shows,
    map,
    screen: { name: "none" },
  });

/** The cards are a tab of the Codex, and the rest closes by Escape alone. */
const exitOf = ({ screen }: LiveWhereabouts): Exit =>
  (EXITS as Partial<Record<OpenScreen["name"], Exit>>)[
    screen?.name ?? "none"
  ] ?? byEscape;

/** Back to the bare map, by the own way out of what is open. */
const leave = (deps: TripDeps): Step => ({
  name: "leave what is open",
  cost: (at) => (isOnMap(at) ? null : COST.leave),
  after: (at) => ({ ...at, screen: { name: "none" } }),
  make: (at) => {
    deps.log("info", `out of ${at.screen?.name ?? "a screen with no name"}`);
    return exitOf(at)(deps, at);
  },
});

const meetNeeds = (deps: TripDeps, { needs = {}, ...step }: Step): Step => ({
  ...step,
  make: async (at) => {
    // The Location is read again after it.
    if (needs.auto === "off" && at.auto === "on") {
      deps.log("info", `"${step.name}" needs AUTO off`);
      await keepAuto(deps, "off");
    } else {
      await step.make(at);
    }
  },
});

/** Every edge there is. What a teleport takes depends on the trip: from
 *  `start` on it may use up `mayUse`. */
export const edgesOf = (
  deps: TripDeps,
  trip: {
    start: LiveWhereabouts;
    mayUse: number;
    isThere: (at: LiveWhereabouts) => boolean;
  }
): readonly Step[] => [
  leave(deps),
  turnPage(deps),
  ...ALL.flatMap(({ steps }) => steps(deps)).map((step) =>
    meetNeeds(deps, step)
  ),
  ...[...MAPS].map(([map, shows]): Step => {
    const edge = teleportEdge(deps, {
      ...trip,
      map,
      after: arrivedOn(map, shows),
    });
    return {
      ...edge,
      make: async (at) => {
        await mayLeaveMap(deps, at);
        await edge.make(at);
      },
    };
  }),
];

const spots = ALL.flatMap(({ spotOf }) => spotOf ?? []);

/** Where that is: two states of the same name are one place. */
export const placeOf = (at: LiveWhereabouts): string =>
  `${at.map} ${JSON.stringify(at.screen)} ${at.attackBar?.page} ${spots.map((spotOf) => spotOf(at)).join()}`;
