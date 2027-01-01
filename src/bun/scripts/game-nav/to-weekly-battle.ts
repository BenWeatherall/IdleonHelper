// The way into the Weekly Battle (ADR 0200): in the World 2 town, get the boss in
// the window, and click it. It opens at once, wherever the character stands.
//
// The boss is another one each week, so no image is a second source here. A
// click that is wrong only walks somewhere else in the town.

import type { LiveWhereabouts } from "../../game/game";
import type { WayIn } from "./location/way-in";
import { COST, isInView, MIDDLE_X, walkTowards } from "./town-moves";
import { isOnMap, readUntil } from "./trip";

const TOWN = { map: 50, name: "World 2 town" };
/** Where the boss is planned to be after a teleport or a walk. */
const IN_MIDDLE = { x: MIDDLE_X, y: 270 } as const;
/** Longer than a slow game takes to show a click (#292, #314). */
const SHOWS_MS = 3500;

const isWeekly = (at: LiveWhereabouts): boolean =>
  at.screen?.name === "weekly battle";
const isBossInView = (at: LiveWhereabouts): boolean =>
  at.weeklyBoss !== null && isInView(at.weeklyBoss.at);
const canClick = (at: LiveWhereabouts): boolean =>
  isOnMap(at) && at.isSettled && isBossInView(at);
/** A walk brings it nearer: it is out to a side. */
const isAside = (at: LiveWhereabouts): boolean =>
  at.weeklyBoss !== null &&
  !isInView({ x: at.weeklyBoss.at.x, y: IN_MIDDLE.y });

export const WEEKLY_BATTLE: WayIn = {
  name: "the Weekly Battle",
  isThere: isWeekly,
  from: { ...TOWN, shows: { weeklyBoss: { at: IN_MIDDLE } } },
  spotOf: (at) => `${isBossInView(at)}`,
  progressOf: ({ weeklyBoss: boss }) => `${boss && Math.round(boss.at.x / 50)}`,
  steps: (deps) => {
    const { game } = deps;
    return [
      {
        name: "walk towards the weekly boss",
        cost: (at) => (isOnMap(at) && isAside(at) ? COST.walk : null),
        needs: { keys: true },
        after: (at) => ({ ...at, weeklyBoss: { at: IN_MIDDLE } }),
        make: (at) => walkTowards(deps, at.weeklyBoss!.at),
      },
      {
        name: "open the Weekly Battle",
        cost: (at) => (canClick(at) ? COST.small : null),
        after: (at) => ({ ...at, screen: { name: "weekly battle" } }),
        make: async () => {
          // Brings the Game window to its size, which the point is for.
          await game.look({ image: "ui/codex" });
          // Asked last: the camera may have moved.
          const at = await game.whereabouts();
          if (at === null || !canClick(at)) {
            return;
          }
          await game.click(at.weeklyBoss!.at);
          await readUntil(deps, isWeekly, SHOWS_MS);
        },
      },
    ];
  },
};
