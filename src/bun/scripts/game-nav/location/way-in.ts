// One way into a part of the game, and the trip along it (ADR 0200): out of
// what is open, to its map if it has one, and in by its own steps. Leaving,
// the teleport, the keys and AUTO are the same for all, so they are here.

import type { LiveWhereabouts } from "../../../game/game";
import type { Move } from "../../_shared/route/route";
import { keepAuto } from "../auto";
import { giveFocus } from "../quick-ref-moves";
import { COST, townTeleport } from "../town-moves";
import { followTrip, isOnMap, type TripDeps, type TripEnd } from "../trip";

/** What must hold right before a step. Attributes, not places: they never make
 *  two places out of one. */
export type Needs = {
  auto?: "off";
  /** The game takes keys, as for a walk. */
  keys?: true;
};

export type Step = Move<LiveWhereabouts> & { needs?: Needs };

export type WayIn = {
  /** For the log. */
  name: string;
  isThere: (at: LiveWhereabouts) => boolean;
  /** "anywhere": by the bottom bar or the Codex, which take the place of what
   *  is open. Else the map that it starts on. */
  from:
    | "anywhere"
    | {
        map: number;
        name: string;
        /** What that map shows after a teleport; only planned with. */
        shows: Partial<LiveWhereabouts>;
      };
  steps: (deps: TripDeps) => readonly Step[];
  /** Where on the map the character or the camera is, as far as a step asks. */
  spotOf?: (at: LiveWhereabouts) => string;
  /** The same, but finer: what a step that helped has changed. */
  progressOf?: (at: LiveWhereabouts) => string;
};

/** There is no way in, and none is to be tried. */
export class Barred extends Error {}

const meetNeeds = (deps: TripDeps, { needs = {}, ...step }: Step): Step => ({
  ...step,
  make: async (at) => {
    // One at a time: the Location is read again after each, and to give the
    // game keys opens the Codex.
    if (needs.keys && !at.takesKeys) {
      deps.log("info", `"${step.name}" needs the game to take keys`);
      await giveFocus(deps, at);
    } else if (needs.auto === "off" && at.auto === "on") {
      deps.log("info", `"${step.name}" needs AUTO off`);
      await keepAuto(deps, "off");
    } else {
      await step.make(at);
    }
  },
});

/** Back to the bare map. By Escape, whatever it is: the Game-nodes' own ways
 *  out are to come (ADR 0200). */
const leave = (deps: TripDeps, { isThere }: WayIn): Step => ({
  name: "close what is open",
  cost: (at) => (isOnMap(at) || isThere(at) ? null : COST.small),
  after: (at) => ({ ...at, screen: { name: "none" } }),
  make: async (at) => {
    if (at.takesKeys) {
      await deps.closePanels();
    } else {
      await giveFocus(deps, at);
    }
  },
});

export const followWayIn = async (
  deps: TripDeps,
  way: WayIn,
  /** Teleports the trip may use up; free ones do not count. */
  { mayUse = 1 }: { mayUse?: number } = {}
): Promise<TripEnd> => {
  const { log } = deps;
  const { name, isThere, from, spotOf, progressOf } = way;
  const start = await deps.game.whereabouts();
  // Without the debug port nobody waits: the images are the way then. So they
  // are from a screen that is not known, which may be the attacks over CODEX.
  if (start === null || (from === "anywhere" && start.screen === null)) {
    return "cannot tell";
  }
  const steps = way.steps(deps).map((step) => meetNeeds(deps, step));
  const placeOf = (at: LiveWhereabouts): string =>
    `${at.map} ${JSON.stringify(at.screen)} ${spotOf?.(at)}`;
  const trip = {
    isThere,
    placeOf,
    // An attribute that changed is progress, though the place is the same.
    progressOf: (at: LiveWhereabouts) =>
      `${placeOf(at)} ${at.takesKeys} ${at.auto} ${progressOf?.(at)}`,
  };
  if (from === "anywhere") {
    const end = await followTrip(deps, {
      ...trip,
      isReady: ({ isChangingMap }) => !isChangingMap,
      moves: steps,
      onNoWay: () => {},
    });
    // Only from a screen that is not known, met on the way.
    return end === "barred" ? "cannot tell" : end;
  }
  const isReady = ({ isSettled }: LiveWhereabouts): boolean => isSettled;
  const teleport = townTeleport(deps, {
    town: from,
    mayUse,
    start,
    isReady: (at) => isReady(at) || isThere(at),
    // The game closes all that is open when a map starts.
    arrived: (at) => ({
      ...at,
      map: from.map,
      screen: { name: "none" },
      ...from.shows,
    }),
  });
  try {
    return await followTrip(deps, {
      ...trip,
      isReady,
      moves: [leave(deps, way), teleport.move, ...steps],
      onNoWay: (at) => teleport.sayNoWay(at, name),
    });
  } catch (error) {
    if (error instanceof Barred) {
      log("error", error.message);
      return "barred";
    }
    throw error;
  }
};
