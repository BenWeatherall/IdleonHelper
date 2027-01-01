// The way into Farming (ADR 0200): in the World 6 town, walk until the farm is in
// the window, and click it.
//
// The farm takes a click from anywhere in view: the character then walks there
// by itself, and Farming opens when it arrives.

import type { LiveWhereabouts, Target } from "../../game/game";
import type { WayIn } from "./location/way-in";
import { COST, isInView, MIDDLE_X, walkTowards } from "./town-moves";
import { isOnMap, readUntil } from "./trip";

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
const canClick = (at: LiveWhereabouts): boolean =>
  isOnMap(at) && at.isSettled && at.farm !== null && isInView(at.farm.at);

const IN_VIEW = { at: { x: MIDDLE_X, y: 113 }, isHeading: false };

export const FARMING: WayIn = {
  name: "Farming",
  isThere: isFarming,
  from: { ...TOWN, shows: { farm: IN_VIEW } },
  spotOf: ({ farm }) => `${farm !== null && isInView(farm.at)}`,
  progressOf: ({ farm }) => `${farm && Math.round(farm.at.x / 50)}`,
  steps: (deps) => {
    const { game, log, now } = deps;
    return [
      {
        name: "walk towards the farm",
        cost: (at) =>
          isOnMap(at) && at.farm !== null && !isInView(at.farm.at)
            ? COST.walk
            : null,
        needs: { keys: true },
        after: (at) => ({ ...at, farm: IN_VIEW }),
        make: (at) => walkTowards(deps, at.farm!.at),
      },
      {
        name: "open Farming",
        cost: (at) => (canClick(at) ? COST.small : null),
        after: (at) => ({ ...at, screen: { name: "farming" } }),
        make: async () => {
          // The second source (ADR 0123). It also brings the Game window to its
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
  },
};
