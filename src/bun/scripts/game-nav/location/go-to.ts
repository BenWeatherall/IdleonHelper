// Takes the player from one Location to another (ADR 0200): out of the
// Game-node that is open, by its own way out, to another map if need be, and
// into the one that is wanted. It plans and reads; the moves are the `Hands`'.

import { GAME_MAPS, mapName } from "../../../../shared/world-map/maps";
import type { Game, LiveWhereabouts } from "../../../game/game";
import { followRoute, type Move } from "../../_shared/route/route";
import { COST, teleportsFor } from "../town-moves";
import { readReady, type Reads } from "../trip";
import {
  type Entry,
  GAME_NODES,
  type GameNodeId,
  nodeOf,
  unmetNeed,
} from "./game-nodes";

/** "unknown": a screen that the game does not name. */
export type Inside = GameNodeId | "unknown" | null;

/** The map, and what is open over it: the only two that make a place. */
export type Location = { map: number; inside: Inside };

export type Attributes = Pick<
  LiveWhereabouts,
  "auto" | "takesKeys" | "teleport"
>;

export type Here = Location & Attributes;

/** A Game-node, or the bare map with that number. */
export type Destination = GameNodeId | number;

/** What a way out answers. "blocked": it cannot be left now, and nothing was
 *  given up. */
export type WayOut =
  | { way: "out" }
  | { way: "blocked"; why: string }
  | { way: "cannot tell" };

/** Who makes the moves. None is believed: the Location is read again after. */
export type Hands = {
  leave: (inside: Exclude<Inside, null>) => Promise<WayOut>;
  teleport: (map: number) => Promise<void>;
  /** From the bare map, with the needs of the way in met. */
  enter: (node: GameNodeId, entry: Entry) => Promise<void>;
  setAuto: (state: "on" | "off") => Promise<void>;
  /** May open the Codex: that is left again by its way out. */
  giveKeys: () => Promise<void>;
};

export type LocationDeps = Reads & {
  game: Pick<Game, "whereabouts" | "openScreen">;
  log: (level: "info" | "warn", msg: string) => void;
  hands: Hands;
};

export type Arrived =
  | { end: "there" }
  /** Without the game's debug port, or when it stopped answering. */
  | { end: "cannot tell" }
  /** Nothing leads there from here. */
  | { end: "no way" }
  | { end: "blocked"; inside: Exclude<Inside, null>; why: string }
  /** A move changed nothing, however often it was made. */
  | { end: "stuck"; move: string };

class Blocked extends Error {
  constructor(
    readonly inside: Exclude<Inside, null>,
    readonly why: string
  ) {
    super(why);
  }
}
class CannotTell extends Error {}

/** Where the player is; null when it cannot be told, or not in time. */
export const readHere = async (deps: LocationDeps): Promise<Here | null> => {
  // A Game-node may hold the character still.
  const at = await readReady(
    deps,
    ({ isChangingMap, isSettled, screen }) =>
      !isChangingMap && (isSettled || screen?.name !== "none")
  );
  if (at === null) {
    return null;
  }
  // The whereabouts name no screen that lies over the attacks.
  const screen = at.screen ?? (await deps.game.openScreen());
  return {
    map: at.map,
    inside: screen === null ? "unknown" : nodeOf(screen),
    auto: at.auto,
    takesKeys: at.takesKeys,
    teleport: at.teleport,
  };
};

const isAt = ({ map, inside }: Location, to: Destination): boolean =>
  typeof to === "number" ? inside === null && map === to : inside === to;

const placeOf = ({ map, inside }: Location): string => `${map} ${inside}`;

const leave = ({ hands }: LocationDeps): Move<Here> => ({
  name: "leave what is open",
  cost: ({ inside }) => (inside === null ? null : COST.small),
  after: (at) => ({ ...at, inside: null }),
  make: async ({ inside }) => {
    if (inside === null) {
      return;
    }
    const out = await hands.leave(inside);
    if (out.way === "blocked") {
      throw new Blocked(inside, out.why);
    }
    if (out.way === "cannot tell") {
      throw new CannotTell();
    }
  },
});

const teleport = (
  { hands }: LocationDeps,
  map: number,
  /** Teleports that must stay left. */
  mustStay: number
): Move<Here> => ({
  name: `teleport to ${mapName(map)}`,
  cost: (at) => {
    const takes = teleportsFor(at, map);
    return at.inside !== null ||
      at.map === map ||
      takes === null ||
      (takes > 0 && at.teleport.left - takes < mustStay)
      ? null
      : COST.teleport + takes * COST.spent;
  },
  after: (at) => ({
    ...at,
    map,
    teleport: {
      ...at.teleport,
      left: at.teleport.left - (teleportsFor(at, map) ?? 0),
    },
  }),
  make: () => hands.teleport(map),
});

const enter = (
  { hands, log }: LocationDeps,
  node: GameNodeId,
  entry: Entry
): Move<Here> => ({
  name: `enter ${node}`,
  cost: ({ map, inside }) =>
    inside === null && (entry.from === "anywhere" || entry.from === map)
      ? COST.small
      : null,
  after: (at) => ({ ...at, inside: node }),
  make: async (at) => {
    // One at a time, and the Location is read again after each: to give the
    // game keys can open the Codex.
    const { needs = {} } = entry;
    const need = unmetNeed(needs, at);
    if (need === "keys") {
      log("info", `${node} needs the game to take keys`);
      await hands.giveKeys();
    } else if (need === "auto" && needs.auto !== undefined) {
      log("info", `${node} needs AUTO ${needs.auto}`);
      await hands.setAuto(needs.auto);
    } else {
      await hands.enter(node, entry);
    }
  },
});

/** The maps from which the way there can go on: all a teleport is made to. */
const mapsTo = (to: Destination): number[] =>
  (typeof to === "number"
    ? [to]
    : GAME_NODES[to].flatMap(({ from }) => (from === "anywhere" ? [] : [from]))
  ).filter((map) => GAME_MAPS.get(map)?.point);

export const goTo = async (
  deps: LocationDeps,
  to: Destination,
  /** Teleports the way may use up; free ones do not count. */
  { mayUse = 1 }: { mayUse?: number } = {}
): Promise<Arrived> => {
  const start = await deps.game.whereabouts();
  if (start === null) {
    // Without the debug port nobody waits.
    return { end: "cannot tell" };
  }
  const mustStay = start.teleport.left - mayUse;
  const moves = [
    leave(deps),
    ...mapsTo(to).map((map) => teleport(deps, map, mustStay)),
    ...(typeof to === "number"
      ? []
      : GAME_NODES[to].map((entry) => enter(deps, to, entry))),
  ];
  try {
    const route = await followRoute<Here>({
      read: () => readHere(deps),
      isThere: (at) => isAt(at, to),
      moves,
      placeOf,
      // An attribute that changed is progress, though the place is the same.
      progressOf: (at) => `${placeOf(at)} ${at.auto} ${at.takesKeys}`,
      onMove: ({ name }, { map, inside }) =>
        deps.log(
          "info",
          `${name}, from ${inside ?? "the map"} on ${mapName(map)}`
        ),
    });
    return route.end === "stuck"
      ? { end: "stuck", move: route.move }
      : { end: route.end };
  } catch (error) {
    if (error instanceof Blocked) {
      return { end: "blocked", inside: error.inside, why: error.why };
    }
    if (error instanceof CannotTell) {
      return { end: "cannot tell" };
    }
    throw error;
  }
};
