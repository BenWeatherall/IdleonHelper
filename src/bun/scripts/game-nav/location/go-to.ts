// The one way to go anywhere in the game (ADR 0200): it reads where the
// character is, plans the fastest way over the one graph, makes the first move
// of it, and starts over.

import type { Game, LiveWhereabouts } from "../../../game/game";
import { sayNoWay } from "../town-moves";
import { followTrip, type TripDeps, type TripEnd } from "../trip";
import { Blocked } from "./exits";
import { type Destination, edgesOf, placeOf, PLACES } from "./graph";
import { Barred } from "./way-in";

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

export const goTo = async (
  given: TripDeps,
  to: Destination,
  /** Teleports the trip may use up; free ones do not count. */
  { mayUse = 1 }: { mayUse?: number } = {}
): Promise<TripEnd> => {
  const deps = { ...given, game: namingAll(given.game) };
  const { name, isThere, from, progressOf, check = () => {} } = PLACES[to];
  const start = await deps.game.whereabouts();
  // Without the debug port nobody waits: the images are the way then. So they
  // are to a panel from a screen that has no name.
  if (start === null || (from === "anywhere" && start.screen === null)) {
    return "cannot tell";
  }
  try {
    const end = await followTrip(deps, {
      isThere,
      placeOf,
      // An attribute that changed is progress, though the place is the same.
      progressOf: (at) => `${placeOf(at)} ${at.auto} ${progressOf?.(at)}`,
      // A panel opens too while the game holds the character still.
      isReady: ({ isSettled, isChangingMap }: LiveWhereabouts) =>
        from === "anywhere" ? !isChangingMap : isSettled,
      moves: edgesOf(deps, { start, mayUse, isThere }),
      check,
      onNoWay: (at) => {
        if (from !== "anywhere") {
          sayNoWay(deps, { at, start, mayUse, map: from.map, place: name });
        }
      },
    });
    // Only from a screen that has no name, met on the way.
    return end === "barred" && from === "anywhere" ? "cannot tell" : end;
  } catch (error) {
    if (error instanceof Barred || error instanceof Blocked) {
      deps.log("error", error.message);
      return "barred";
    }
    throw error;
  }
};
