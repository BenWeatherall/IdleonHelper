// The ways into the Sushi Station and Minehead (ADR 0200): in the World 7 town,
// walk until the button is in the window, and open it.
//
// The buttons open to the mouse, not to the character: they are drawn while the
// mouse is over the paper stack, and take a click from anywhere in view.

import type { LiveWhereabouts, OpenScreen } from "../../game/game";
import { Barred, type WayIn } from "./location/way-in";
import { COST, HARMLESS, isInView, MIDDLE_X, walkTowards } from "./town-moves";
import { isOnMap, readUntil, type TripDeps } from "./trip";
import { STATION_LABEL } from "./world-7-town";

const TOWN = { map: 300, name: "World 7 town" };

/** Half the button: its label's image is on it when seen this near. */
const BUTTON_REACH = { x: 50, y: 30 } as const;

/** The button grows for 0.3 s once the mouse is there. */
const GROWS_MS = 1500;
const LABEL_MS = 1000;
/** Longer than a slow game takes to show a click (#292, #314). */
const SHOWS_MS = 3500;

const IN_VIEW = {
  at: { x: MIDDLE_X, y: 93 },
  isGrown: false,
  isUnlocked: true,
};

/** The second source (ADR 0123): what lies over the menu, the data cannot say.
 *  Only the station's label is known by an image, so it stands for the menu. An
 *  account without the station has no label. */
const isLabelSeen = async (
  { game }: TripDeps,
  { stationButton }: LiveWhereabouts
): Promise<boolean> => {
  if (!stationButton?.isUnlocked) {
    return true;
  }
  const { at } = stationButton;
  const labels = await game.waitFor(STATION_LABEL, { timeoutMs: LABEL_MS });
  return labels.some(
    ({ point }) =>
      Math.abs(point.x - at.x) <= BUTTON_REACH.x &&
      Math.abs(point.y - at.y) <= BUTTON_REACH.y
  );
};

/** By one of the buttons that open over the paper stack. */
const byTownMenu = ({
  id,
  name,
  screen,
  whose,
}: {
  id: "stationButton" | "mineheadButton";
  /** For the log. */
  name: string;
  whose: string;
  screen: OpenScreen["name"];
}): WayIn => {
  const isThere = (at: LiveWhereabouts) => at.screen?.name === screen;
  return {
    name,
    isThere,
    from: { ...TOWN, shows: { [id]: IN_VIEW } },
    spotOf: ({ [id]: button }) => `${button !== null && isInView(button.at)}`,
    progressOf: ({ [id]: button }) =>
      `${button && Math.round(button.at.x / 50)}`,
    steps: (deps) => {
      const { game, log } = deps;
      return [
        {
          name: "walk to the paper stack",
          cost: (at) =>
            isOnMap(at) && at[id] !== null && !isInView(at[id].at)
              ? COST.walk
              : null,
          needs: { keys: true },
          after: (at) => ({ ...at, [id]: IN_VIEW }),
          make: (at) => walkTowards(deps, at[id]!.at),
        },
        {
          name: `open ${name}`,
          cost: (at) =>
            isOnMap(at) && at[id] !== null && isInView(at[id].at)
              ? COST.small
              : null,
          after: (at) => ({ ...at, screen: { name: screen } as OpenScreen }),
          make: async ({ [id]: button }) => {
            // Without a click first the game ignores the move.
            await game.click(HARMLESS);
            await game.hover(button!.at);
            const isOpen = (at: LiveWhereabouts): boolean =>
              isOnMap(at) &&
              at[id] !== null &&
              at[id].isGrown &&
              isInView(at[id].at);
            const at = await readUntil(deps, isOpen, GROWS_MS);
            if (at === null || !isOpen(at)) {
              // Nothing is clicked on what is not there: planned anew.
              log("warn", `${whose} button did not open to the mouse`);
              return;
            }
            if (!at[id]!.isUnlocked) {
              throw new Barred(`${name} is not unlocked`);
            }
            const to = at[id]!.at;
            if (!(await isLabelSeen(deps, at))) {
              log(
                "warn",
                `no click: the game has ${whose} button at ${to.x},${to.y}, but the menu's label is not seen there`
              );
              return;
            }
            await game.click(to);
            await readUntil(deps, isThere, SHOWS_MS);
          },
        },
      ];
    },
  };
};

export const SUSHI_STATION = byTownMenu({
  id: "stationButton",
  name: "the Sushi Station",
  whose: "the Sushi Station's",
  screen: "sushi station",
});
export const MINEHEAD = byTownMenu({
  id: "mineheadButton",
  name: "Minehead",
  whose: "Minehead's",
  screen: "minehead",
});
