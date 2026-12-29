// The way to Farming from any map, planned by what the game says of itself
// (ADR 0080): close what is open, teleport to the World 6 town, walk until the
// farm is in the window, and click it.
//
// The farm takes a click from anywhere in view: the character then walks there
// by itself, and Farming opens when it arrives.

import type { LiveWhereabouts, Target } from "../../game/game";
import type { Move } from "../_shared/route/route";
import { closeCodex, openCodex } from "./quick-ref-moves";
import {
  COST,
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

const TOWN = { map: 250, name: "World 6 town" };

/** The trowel, the sack and the sprout. The character hides them when it
 *  stands at the farm, as it does once Farming was closed. */
export const FARM: Target = { image: "ui/map/world-6/town/farming_station" };
/** Half the box that takes the click: the image is on it when seen this near. */
const FARM_REACH = { x: 52, y: 60 } as const;

/** Longer than a slow game takes to show a click (#292, #314). */
const SHOWS_MS = 3500;
/** The walk to the farm, from the far end of the town. A guess. */
const WALKS_MS = 30_000;

const isFarming = (at: LiveWhereabouts): boolean =>
  at.screen?.name === "farming";
const isReady = (at: LiveWhereabouts): boolean => at.isSettled || isFarming(at);
const canClick = (at: LiveWhereabouts): boolean =>
  isOnMap(at) && at.isSettled && at.farm !== null && isInView(at.farm.at);

export const goToFarming = async (
  deps: TripDeps,
  /** Teleports the trip may use up; free ones do not count. */
  { mayUse = 1 }: { mayUse?: number } = {}
): Promise<TripEnd> => {
  const { game, log, now } = deps;
  // Without the debug port nobody waits: the images are the way then.
  const start = await game.whereabouts();
  if (start === null) {
    return "cannot tell";
  }
  const farm = { at: { x: MIDDLE_X, y: 113 }, isHeading: false };
  const teleport = townTeleport(deps, {
    town: TOWN,
    mayUse,
    start,
    isReady,
    arrived: (at) => ({ ...at, map: TOWN.map, farm }),
  });

  const moves: readonly Move<LiveWhereabouts>[] = [
    closeWhatIsOpen(deps, (at) => !isOnMap(at) && !isFarming(at)),
    // Escape and the walk are lost while the game takes no keys.
    openCodex(deps, (at) => !isFarming(at) && !at.takesKeys),
    closeCodex(deps),
    teleport.move,
    {
      name: "walk towards the farm",
      cost: (at) =>
        isOnMap(at) && at.takesKeys && at.farm !== null && !isInView(at.farm.at)
          ? COST.walk
          : null,
      after: (at) => ({ ...at, farm }),
      make: (at) => walkTowards(deps, at.farm!.at),
    },
    {
      name: "open Farming",
      cost: (at) => (canClick(at) ? COST.small : null),
      after: (at) => ({ ...at, screen: { name: "farming" } }),
      make: async () => {
        // The second source (ADR 0080). It also brings the Game window to its
        // size, which the point is for.
        const seen = await game.look(FARM);
        // Asked last: the camera may have moved, and with Farming open the
        // same click would harvest a plot.
        const at = await game.whereabouts();
        if (at === null || !canClick(at)) {
          return;
        }
        const to = at.farm!.at;
        const isElsewhere =
          seen.length > 0 &&
          !seen.some(
            ({ point }) =>
              Math.abs(point.x - to.x) <= FARM_REACH.x &&
              Math.abs(point.y - to.y) <= FARM_REACH.y
          );
        if (isElsewhere) {
          log(
            "warn",
            `no click: the game has the farm at ${to.x},${to.y}, but it is seen elsewhere`
          );
          return;
        }
        await game.click(to);
        // As long as the character is on its way, the click landed.
        let headedAt = now();
        await readUntil(
          deps,
          (next) => {
            if (next.farm?.isHeading) {
              headedAt = now();
            }
            return isFarming(next) || now() - headedAt >= SHOWS_MS;
          },
          WALKS_MS
        );
      },
    },
  ];

  return followTrip(deps, {
    isThere: isFarming,
    isReady,
    moves,
    placeOf: ({ map, screen, farm: at, takesKeys }) =>
      `${map} ${screen?.name} ${takesKeys} ${at !== null && isInView(at.at)}`,
    progressOf: ({ map, screen, farm: at, takesKeys }) =>
      `${map} ${screen?.name} ${takesKeys} ${at === null ? "" : Math.round(at.at.x / 50)}`,
    onNoWay: (at) => teleport.sayNoWay(at, "Farming"),
  });
};
