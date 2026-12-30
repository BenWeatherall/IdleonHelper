// The way to the Sushi Station from any map, planned by what the game says of
// itself (ADR 0123): close what is open, teleport to the World 7 town, walk
// until the station's button is in the window, and open it.
//
// The button opens to the mouse, not to the character: it is drawn while the
// mouse is over the paper stack, and takes a click from anywhere in view.

import type { LiveWhereabouts } from "../../game/game";
import type { Move } from "../_shared/route/route";
import { closeCodex, openCodex } from "./quick-ref-moves";
import {
  COST,
  HARMLESS,
  isInView,
  MIDDLE_X,
  townTeleport,
  walkTowards,
} from "./town-moves";
import {
  closeWhatIsOpen,
  followTrip,
  isOnMap,
  readUntil,
  type TripDeps,
  type TripEnd,
} from "./trip";
import { STATION_LABEL } from "./world-7-town";

const TOWN = { map: 300, name: "World 7 town" };

/** Half the button: its label's image is on it when seen this near. */
const BUTTON_REACH = { x: 50, y: 30 } as const;

/** The button grows for 0.3 s once the mouse is there. */
const GROWS_MS = 1500;
const LABEL_MS = 1000;
/** Longer than a slow game takes to show a click (#292, #314). */
const SHOWS_MS = 3500;

const isAtStation = (at: LiveWhereabouts): boolean =>
  at.screen?.name === "sushi station";
const isReady = (at: LiveWhereabouts): boolean =>
  at.isSettled || isAtStation(at);

/** The button is locked for this account. */
class StationLocked extends Error {}

export const goToSushiStation = async (
  deps: TripDeps,
  /** Teleports the trip may use up; free ones do not count. */
  { mayUse = 1 }: { mayUse?: number } = {}
): Promise<TripEnd> => {
  const { game, log } = deps;
  // Without the debug port nobody waits: the images are the way then.
  const start = await game.whereabouts();
  if (start === null) {
    return "cannot tell";
  }
  const button = {
    at: { x: MIDDLE_X, y: 93 },
    isGrown: false,
    isUnlocked: true,
  };

  const teleport = townTeleport(deps, {
    town: TOWN,
    mayUse,
    start,
    isReady,
    arrived: (at) => ({ ...at, map: TOWN.map, stationButton: button }),
  });

  const moves: readonly Move<LiveWhereabouts>[] = [
    closeWhatIsOpen(deps, (at) => !isOnMap(at) && !isAtStation(at)),
    // Escape and the walk are lost while the game takes no keys.
    openCodex(deps, (at) => !isAtStation(at) && !at.takesKeys),
    closeCodex(deps),
    teleport.move,
    {
      name: "walk to the paper stack",
      cost: (at) =>
        isOnMap(at) &&
        at.takesKeys &&
        at.stationButton !== null &&
        !isInView(at.stationButton.at)
          ? COST.walk
          : null,
      after: (at) => ({ ...at, stationButton: button }),
      make: (at) => walkTowards(deps, at.stationButton!.at),
    },
    {
      name: "open the Sushi Station",
      cost: (at) =>
        isOnMap(at) &&
        at.stationButton !== null &&
        isInView(at.stationButton.at)
          ? COST.small
          : null,
      after: (at) => ({ ...at, screen: { name: "sushi station" } }),
      make: async ({ stationButton }) => {
        // Without a click first the game ignores the move.
        await game.click(HARMLESS);
        await game.hover(stationButton!.at);
        const isOpen = (at: LiveWhereabouts): boolean =>
          isOnMap(at) &&
          at.stationButton !== null &&
          at.stationButton.isGrown &&
          isInView(at.stationButton.at);
        const at = await readUntil(deps, isOpen, GROWS_MS);
        if (at === null || !isOpen(at)) {
          // Nothing is clicked on what is not there: planned anew.
          log("warn", "the Sushi Station's button did not open to the mouse");
          return;
        }
        if (!at.stationButton!.isUnlocked) {
          throw new StationLocked("the Sushi Station is not unlocked");
        }
        // The second source (ADR 0123): what lies over it, the data cannot say.
        const to = at.stationButton!.at;
        const labels = await game.waitFor(STATION_LABEL, {
          timeoutMs: LABEL_MS,
        });
        if (
          !labels.some(
            ({ point }) =>
              Math.abs(point.x - to.x) <= BUTTON_REACH.x &&
              Math.abs(point.y - to.y) <= BUTTON_REACH.y
          )
        ) {
          log(
            "warn",
            `no click: the game has the Sushi Station's button at ${to.x},${to.y}, but its label is not seen there`
          );
          return;
        }
        await game.click(to);
        await readUntil(deps, isAtStation, SHOWS_MS);
      },
    },
  ];

  try {
    return await followTrip(deps, {
      isThere: isAtStation,
      isReady,
      moves,
      placeOf: ({ map, screen, stationButton, takesKeys }) =>
        `${map} ${screen?.name} ${takesKeys} ${stationButton !== null && isInView(stationButton.at)}`,
      progressOf: ({ map, screen, stationButton, takesKeys }) =>
        `${map} ${screen?.name} ${takesKeys} ${stationButton === null ? "" : Math.round(stationButton.at.x / 50)}`,
      onNoWay: (at) => teleport.sayNoWay(at, "the Sushi Station"),
    });
  } catch (error) {
    if (error instanceof StationLocked) {
      log("error", error.message);
      return "barred";
    }
    throw error;
  }
};
