// The moves that every way to a place in a town shares (ADR 0123): the teleport
// to the town, and the walk until the place is in the window.

import { mapName, worldOf } from "../../../shared/world-map/maps";
import type { LiveWhereabouts, Point } from "../../game/game";
import type { Move } from "../_shared/route/route";
import { Key } from "../keys";
import { teleporterOf, teleportTo } from "./teleport";
import { isOnMap, readReady, type TripDeps } from "./trip";

const MAPS_PER_WORLD = 50;

/** The part of the Frame where a place of the town can be clicked: whole in
 *  the window, and above the bottom bar. */
const IN_VIEW = { left: 60, right: 900, top: 65, bottom: 470 } as const;
export const MIDDLE_X = 480;

/** On the HP bars, where a click does nothing. The game takes a mouse move only
 *  after a click (#394; docs/game-input.md). */
export const HARMLESS: Point = { x: 280, y: 540 };

/** How fast the town goes by on a walk: 4 taps of 150 ms moved it 211 px
 *  (#244). A walk is measured anew each time, so it need not be exact. */
const WALK_PX_PER_MS = 0.35;
const WALK_MS = { min: 150, max: 2500 } as const;
/** The camera comes to rest after a walk. */
const CAMERA_SETTLE_MS = 600;

/** What a move costs, in seconds: what it took live on 2027-01-01, from the
 *  input until the next one can be made. A teleport that uses one up is worth a
 *  long way round, so `spent` is no time. */
export const COST = {
  /** A button or a thing in view that opens something. */
  click: 0.3,
  /** Any way out of a Game-node. */
  leave: 0.5,
  /** A button of the menu over the paper stack, which has to grow first. */
  townMenu: 0.9,
  rope: 1.3,
  /** The character's way to a ledge. */
  ledge: 2,
  teleport: 3.7,
  spent: 600,
} as const;

/** What a teleport to a map takes: 0 or 1 of the character's teleports, or
 *  null when the game would not let it, or it would kill the character. By the
 *  game's own rule: docs/game-data/whereabouts.md. */
export const teleportsFor = (
  { map: from, teleport }: Pick<LiveWhereabouts, "map" | "teleport">,
  to: number
): 0 | 1 | null => {
  const { left, companion, townsFree, freeMaps, isDeadly } = teleport;
  if (isDeadly) {
    return null;
  }
  const isFree =
    companion === 1 ||
    freeMaps.includes(to) ||
    (townsFree && from % MAPS_PER_WORLD === 0 && to % MAPS_PER_WORLD === 0);
  if (isFree) {
    return 0;
  }
  if (left < 1) {
    return null;
  }
  return companion === 1.5 ? 0 : 1;
};

export const isInView = ({ x, y }: Point): boolean =>
  x >= IN_VIEW.left &&
  x <= IN_VIEW.right &&
  y >= IN_VIEW.top &&
  y <= IN_VIEW.bottom;

/** As the log calls a map. */
const named = (map: number): string =>
  map % MAPS_PER_WORLD === 0 ? `the World ${worldOf(map)} town` : mapName(map);

/** By the game's own count, so that one that lands late counts too. */
const usedSince = (start: LiveWhereabouts, at: LiveWhereabouts): number =>
  Math.max(0, start.teleport.left - at.teleport.left);

/** The teleport to a map. */
export const teleportEdge = (
  deps: TripDeps,
  {
    map,
    mayUse,
    start,
    isThere,
    after,
  }: {
    map: number;
    /** Teleports the trip may use up; free ones do not count. */
    mayUse: number;
    start: LiveWhereabouts;
    /** The end of the trip. */
    isThere: (at: LiveWhereabouts) => boolean;
    /** The state it should lead to; only planned with. */
    after: (at: LiveWhereabouts) => LiveWhereabouts;
  }
): Move<LiveWhereabouts> => {
  const { log } = deps;
  return {
    name: `teleport to ${named(map)}`,
    cost: (at) => {
      const takes = teleportsFor(at, map);
      return !isOnMap(at) ||
        at.map === map ||
        takes === null ||
        usedSince(start, at) + takes > mayUse
        ? null
        : COST.teleport + takes * COST.spent;
    },
    after: (at) => {
      const takes = teleportsFor(at, map) ?? 0;
      return {
        ...after(at),
        teleport: { ...at.teleport, left: at.teleport.left - takes },
      };
    },
    make: async (at) => {
      const result = await teleportTo(teleporterOf(deps), map);
      const then = await readReady(
        deps,
        (now) => now.isSettled || isThere(now)
      );
      if (then === null) {
        log("warn", "cannot tell where the teleport led");
        return;
      }
      const spent = at.teleport.left - then.teleport.left;
      log(
        then.map === map ? "info" : "warn",
        then.map === map
          ? spent > 0
            ? `the teleport used ${spent}, ${then.teleport.left} left`
            : "the teleport was free"
          : `the teleport did not go: ${result}`
      );
    },
  };
};

/** Says why there is no way to a place on a map. */
export const sayNoWay = (
  { log }: Pick<TripDeps, "log">,
  {
    at,
    start,
    mayUse,
    map,
    place,
  }: {
    at: LiveWhereabouts;
    start: LiveWhereabouts;
    mayUse: number;
    map: number;
    /** For the log. */
    place: string;
  }
): void => {
  log(
    "error",
    at.map === map
      ? `no way to ${place} from here in ${named(map)}`
      : at.teleport.isDeadly
        ? "no teleport: the character carries a relic that a teleport destroys, which kills the character"
        : teleportsFor(at, map) === null
          ? `no teleport left to get to ${named(map)}`
          : `no way to ${place} with ${mayUse - usedSince(start, at)} more teleports to use`
  );
};

/** How long the key is held to bring a place to the middle of the window. */
const walkMs = ({ x }: Point): number =>
  Math.round(
    Math.min(
      WALK_MS.max,
      Math.max(WALK_MS.min, Math.abs(x - MIDDLE_X) / WALK_PX_PER_MS)
    )
  );

/** What a walk there costs: all of the way, though one walk may not do it. */
export const walkCost = ({ x }: Point): number =>
  (Math.abs(x - MIDDLE_X) / WALK_PX_PER_MS + CAMERA_SETTLE_MS) / 1000;

/** Walks until the place is near the middle of the window. */
export const walkTowards = async (
  { game, wait }: Pick<TripDeps, "game" | "wait">,
  to: Point
): Promise<void> => {
  await game.key(to.x > MIDDLE_X ? Key.RIGHT : Key.LEFT, {
    holdTime: walkMs(to),
  });
  await wait(CAMERA_SETTLE_MS);
};
