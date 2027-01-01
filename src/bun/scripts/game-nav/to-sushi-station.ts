// The way into the Sushi Station (ADR 0200): in the World 7 town, walk until the
// station's button is in the window, and open it.
//
// The button opens to the mouse, not to the character: it is drawn while the
// mouse is over the paper stack, and takes a click from anywhere in view.

import type { LiveWhereabouts } from "../../game/game";
import { Barred, type WayIn } from "./location/way-in";
import { COST, HARMLESS, isInView, MIDDLE_X, walkTowards } from "./town-moves";
import { isOnMap, readUntil } from "./trip";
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

const IN_VIEW = {
  at: { x: MIDDLE_X, y: 93 },
  isGrown: false,
  isUnlocked: true,
};

export const SUSHI_STATION: WayIn = {
  name: "the Sushi Station",
  isThere: isAtStation,
  from: { ...TOWN, shows: { stationButton: IN_VIEW } },
  spotOf: ({ stationButton: button }) =>
    `${button !== null && isInView(button.at)}`,
  progressOf: ({ stationButton: button }) =>
    `${button && Math.round(button.at.x / 50)}`,
  steps: (deps) => {
    const { game, log } = deps;
    return [
      {
        name: "walk to the paper stack",
        cost: (at) =>
          isOnMap(at) &&
          at.stationButton !== null &&
          !isInView(at.stationButton.at)
            ? COST.walk
            : null,
        needs: { keys: true },
        after: (at) => ({ ...at, stationButton: IN_VIEW }),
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
            throw new Barred("the Sushi Station is not unlocked");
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
  },
};
