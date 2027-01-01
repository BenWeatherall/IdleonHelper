// The way into Summoning (ADR 0200): in the World 6 town, get the table in the
// window, and click it.
//
// The table takes a click from anywhere in view and opens at once. From the
// farm's platform it is below the window: a click on the rope goes down first.

import type { LiveWhereabouts, Point, Target } from "../../game/game";
import type { WayIn } from "./location/way-in";
import { COST, isInView, MIDDLE_X, walkTowards } from "./town-moves";
import { isOnMap, readUntil } from "./trip";

const TOWN = { map: 250, name: "World 6 town" };

export const TABLE: Target = {
  image: "ui/map/world-6/summoning/summoning",
  matcher: {
    kind: "hsv",
    lower: { h: 0, s: 0, v: 128 },
    upper: { h: 192, s: 255, v: 255 },
  },
};
/** The image is of a small figure that hops to the left of the table, where a
 *  click opens nothing: how far it is from the table's middle. */
export const FIGURE_OFF: Point = { x: -57, y: -27 };
/** Half the box around that place. The camera may still move. */
const FIGURE_REACH = { x: 25, y: 50 } as const;

/** Where to click for a figure that is seen. */
export const tableBy = (figure: Point): Point => ({
  x: figure.x - FIGURE_OFF.x,
  y: figure.y - FIGURE_OFF.y,
});

/** Longer than a slow game takes to show a click (#292, #314). */
const SHOWS_MS = 3500;
/** The way down the rope, from the far end of the platform. A guess. */
const CLIMBS_MS = 15_000;
/** Where the rope is wide enough in the window to be clicked. */
const ROPE_VIEW = { left: 40, right: 920 } as const;

const isSummoning = (at: LiveWhereabouts): boolean =>
  at.screen?.name === "summoning";
const isTableInView = (at: LiveWhereabouts): boolean =>
  at.summoningTable !== null && isInView(at.summoningTable.at);
const canClick = (at: LiveWhereabouts): boolean =>
  isOnMap(at) && at.isSettled && isTableInView(at);
/** The table is below the window, so the character is on a platform. */
const isAbove = (at: LiveWhereabouts): boolean =>
  at.summoningTable !== null && at.summoningTable.at.y > 470;
const canGoDown = (at: LiveWhereabouts): boolean => {
  if (!isOnMap(at) || !at.isSettled || !isAbove(at)) {
    return false;
  }
  const { rope } = at.summoningTable!;
  return (
    rope.takesClick &&
    rope.at.x >= ROPE_VIEW.left &&
    rope.at.x <= ROPE_VIEW.right
  );
};

const IN_VIEW: LiveWhereabouts["summoningTable"] = {
  at: { x: MIDDLE_X, y: 332 },
  rope: { at: { x: MIDDLE_X, y: 332 }, takesClick: true },
};

export const SUMMONING: WayIn = {
  name: "Summoning",
  isThere: isSummoning,
  from: { ...TOWN, shows: { summoningTable: IN_VIEW } },
  spotOf: (at) => `${isAbove(at)} ${isTableInView(at)}`,
  progressOf: ({ summoningTable: table }) =>
    `${table && Math.round(table.at.x / 50)} ${table && Math.round(table.at.y / 20)}`,
  steps: (deps) => {
    const { game, log } = deps;
    return [
      {
        name: "walk towards the Summoning table",
        cost: (at) =>
          isOnMap(at) &&
          at.summoningTable !== null &&
          !isTableInView(at) &&
          !canGoDown(at)
            ? COST.walk
            : null,
        needs: { keys: true },
        after: (at) => ({ ...at, summoningTable: IN_VIEW }),
        make: (at) => {
          const { at: table, rope } = at.summoningTable!;
          return walkTowards(deps, isAbove(at) ? rope.at : table);
        },
      },
      {
        name: "go down the rope",
        cost: (at) => (canGoDown(at) ? COST.walk : null),
        after: (at) => ({ ...at, summoningTable: IN_VIEW }),
        make: async () => {
          // Brings the Game window to its size, which the point is for. A click
          // that is wrong here only walks somewhere else.
          await game.look(TABLE);
          const at = await game.whereabouts();
          if (at === null || !canGoDown(at)) {
            return;
          }
          await game.click(at.summoningTable!.rope.at);
          await readUntil(deps, (next) => !isAbove(next), CLIMBS_MS);
        },
      },
      {
        name: "open Summoning",
        cost: (at) => (canClick(at) ? COST.small : null),
        after: (at) => ({ ...at, screen: { name: "summoning" } }),
        make: async () => {
          // The second source (ADR 0123). It also brings the Game window to its
          // size, which the point is for.
          const seen = await game.look(TABLE);
          // Asked last: the camera may have moved, and with Summoning open the
          // same click would close it.
          const at = await game.whereabouts();
          if (at === null || !canClick(at)) {
            return;
          }
          const to = at.summoningTable!.at;
          const isElsewhere =
            seen.length > 0 &&
            !seen.some(({ point }) => {
              const { x, y } = tableBy(point);
              return (
                Math.abs(x - to.x) <= FIGURE_REACH.x &&
                Math.abs(y - to.y) <= FIGURE_REACH.y
              );
            });
          if (isElsewhere) {
            log(
              "warn",
              `no click: the game has the Summoning table at ${to.x},${to.y}, but it is seen elsewhere`
            );
            return;
          }
          await game.click(to);
          await readUntil(deps, isSummoning, SHOWS_MS);
        },
      },
    ];
  },
};
