// One way into a part of the game, and the trip along it (ADR 0200): out of
// what is open, to its map if it has one, and in by its own steps. Leaving,
// the teleport, the keys and AUTO are the same for all, so they are here.

import type { Game, LiveWhereabouts } from "../../../game/game";
import type { Move } from "../../_shared/route/route";
import { keepAuto } from "../auto";
import { giveFocus } from "../quick-ref-moves";
import { COST, townTeleport } from "../town-moves";
import { followTrip, isOnMap, type TripDeps, type TripEnd } from "../trip";
import { Blocked, type Exit, mayLeaveMap } from "./exits";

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
  /** "anywhere": by the bottom bar or the Codex. Else the map that it starts
   *  on. */
  from:
    | "anywhere"
    | {
        map: number;
        name: string;
        /** What that map shows after a teleport; only planned with. */
        shows: Partial<LiveWhereabouts>;
      };
  steps: (deps: TripDeps) => readonly Step[];
  /** What is open on the way there, and so is not left first. */
  passes?: (at: LiveWhereabouts) => boolean;
  /** Where on the map the character or the camera is, as far as a step asks. */
  spotOf?: (at: LiveWhereabouts) => string;
  /** The same, but finer: what a step that helped has changed. */
  progressOf?: (at: LiveWhereabouts) => string;
};

/** There is no way in, and none is to be tried. */
export class Barred extends Error {}

/** The way out of what is open there. */
export type ExitOf = (at: LiveWhereabouts) => Exit;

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

/** Back to the bare map, by the own way out of what is open. */
const leave = (deps: TripDeps, way: WayIn, exitOf: ExitOf): Step => ({
  name: "leave what is open",
  cost: (at) =>
    isOnMap(at) || way.isThere(at) || way.passes?.(at) ? null : COST.small,
  after: (at) => ({ ...at, screen: { name: "none" } }),
  make: (at) => {
    deps.log("info", `out of ${at.screen?.name ?? "a screen with no name"}`);
    return exitOf(at)(deps, at);
  },
});

/** Over the attacks the whereabouts name no screen: the game does when it is
 *  asked for the screen alone. */
const namingAll = (game: Game): Game => ({
  ...game,
  whereabouts: async () => {
    const at = await game.whereabouts();
    return at?.screen === null
      ? { ...at, screen: await game.openScreen() }
      : at;
  },
});

export const followWayIn = async (
  given: TripDeps,
  way: WayIn,
  exitOf: ExitOf,
  /** Teleports the trip may use up; free ones do not count. */
  { mayUse = 1 }: { mayUse?: number } = {}
): Promise<TripEnd> => {
  const deps = { ...given, game: namingAll(given.game) };
  const { log } = deps;
  const { name, isThere, from, spotOf, progressOf } = way;
  const start = await deps.game.whereabouts();
  // Without the debug port nobody waits: the images are the way then. So they
  // are to a panel from a screen that has no name.
  if (start === null || (from === "anywhere" && start.screen === null)) {
    return "cannot tell";
  }
  const steps = way.steps(deps).map((step) => ({
    ...meetNeeds(deps, step),
    cost: (at: LiveWhereabouts) =>
      isOnMap(at) || way.passes?.(at) ? step.cost(at) : null,
  }));
  const out = leave(deps, way, exitOf);
  const placeOf = (at: LiveWhereabouts): string =>
    `${at.map} ${JSON.stringify(at.screen)} ${spotOf?.(at)}`;
  const trip = {
    isThere,
    placeOf,
    // An attribute that changed is progress, though the place is the same.
    progressOf: (at: LiveWhereabouts) =>
      `${placeOf(at)} ${at.takesKeys} ${at.auto} ${progressOf?.(at)}`,
  };
  try {
    if (from === "anywhere") {
      const end = await followTrip(deps, {
        ...trip,
        isReady: ({ isChangingMap }) => !isChangingMap,
        moves: [out, ...steps],
        onNoWay: () => {},
      });
      // Only from a screen that has no name, met on the way.
      return end === "barred" ? "cannot tell" : end;
    }
    const isReady = ({ isSettled }: LiveWhereabouts): boolean => isSettled;
    const { move: teleport, sayNoWay } = townTeleport(deps, {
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
    return await followTrip(deps, {
      ...trip,
      isReady,
      moves: [
        out,
        {
          ...teleport,
          make: async (at) => {
            await mayLeaveMap(deps, at);
            await teleport.make(at);
          },
        },
        ...steps,
      ],
      onNoWay: (at) => sayNoWay(at, name),
    });
  } catch (error) {
    if (error instanceof Barred || error instanceof Blocked) {
      log("error", error.message);
      return "barred";
    }
    throw error;
  }
};
