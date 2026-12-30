// The moves that every way to a place in a town shares (ADR 0123): the teleport
// to the town, and the walk until the place is in the window.

import { WORLDS } from "../../../shared/world-map/maps";
import type { LiveWhereabouts, Point } from "../../game/game";
import type { Move } from "../_shared/route/route";
import { Key } from "../keys";
import { type Teleporter, teleportTo } from "./teleport";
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

/** What a move costs, in about the seconds it takes. A teleport that uses one
 *  up is worth a long way round. */
export const COST = { small: 1, walk: 3, teleport: 8, spent: 600 } as const;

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

/** The teleport to a town, and why there is no way when it cannot be made. */
export const townTeleport = (
  deps: TripDeps,
  {
    town,
    mayUse,
    start,
    isReady,
    arrived,
  }: {
    town: { map: number; name: string };
    /** Teleports the trip may use up; free ones do not count. */
    mayUse: number;
    start: LiveWhereabouts;
    isReady: (at: LiveWhereabouts) => boolean;
    /** The state it should lead to; only planned with. */
    arrived: (at: LiveWhereabouts) => LiveWhereabouts;
  }
): {
  move: Move<LiveWhereabouts>;
  /** Says why there is no way to the place in the town. */
  sayNoWay: (at: LiveWhereabouts, place: string) => void;
} => {
  const { game, log, wait, now, closeMessage, closePanels } = deps;
  /** By the game's own count, so that one that lands late counts too. */
  const usedBy = ({ teleport }: LiveWhereabouts): number =>
    Math.max(0, start.teleport.left - teleport.left);
  const teleporter: Teleporter = {
    game,
    wait,
    now,
    worlds: WORLDS,
    clearScreen: async () => {
      const isClear = (await closePanels()) !== false;
      await closeMessage();
      return isClear;
    },
  };
  return {
    move: {
      name: `teleport to the ${town.name}`,
      cost: (at) => {
        const takes = teleportsFor(at, town.map);
        return !isOnMap(at) ||
          at.map === town.map ||
          takes === null ||
          usedBy(at) + takes > mayUse
          ? null
          : COST.teleport + takes * COST.spent;
      },
      after: arrived,
      make: async (at) => {
        const result = await teleportTo(teleporter, town.map);
        const after = await readReady(deps, isReady);
        if (after === null) {
          log("warn", "cannot tell where the teleport led");
          return;
        }
        const spent = at.teleport.left - after.teleport.left;
        log(
          after.map === town.map ? "info" : "warn",
          after.map === town.map
            ? spent > 0
              ? `the teleport used ${spent}, ${after.teleport.left} left`
              : "the teleport was free"
            : `the teleport did not go: ${result}`
        );
      },
    },
    sayNoWay: (at, place) => {
      const takes = teleportsFor(at, town.map);
      log(
        "error",
        at.map === town.map
          ? `no way to ${place} from here in the ${town.name}`
          : at.teleport.isDeadly
            ? "no teleport: the character carries a relic that a teleport destroys, which kills the character"
            : takes === null
              ? `no teleport left to get to the ${town.name}`
              : `no way to ${place} with ${mayUse - usedBy(at)} more teleports to use`
      );
    },
  };
};

/** Walks until the place is near the middle of the window. */
export const walkTowards = async (
  { game, wait }: Pick<TripDeps, "game" | "wait">,
  to: Point
): Promise<void> => {
  const way = to.x - MIDDLE_X;
  await game.key(way > 0 ? Key.RIGHT : Key.LEFT, {
    holdTime: Math.round(
      Math.min(
        WALK_MS.max,
        Math.max(WALK_MS.min, Math.abs(way) / WALK_PX_PER_MS)
      )
    ),
  });
  await wait(CAMERA_SETTLE_MS);
};
