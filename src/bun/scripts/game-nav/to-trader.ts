// The way to Legumulyte in the Troll Broodnest (ADR 0200): a spot on the map, for
// nothing opens there. From where his ledge is out of the window the character
// goes nearer first, from place to place. A ticket dropped from that ledge is his.

import type { LiveWhereabouts, Point, Target } from "../../game/game";
import type { WayIn } from "./location/way-in";
import { COST } from "./town-moves";
import { isOnMap, readUntil, type TripDeps } from "./trip";

const BROODNEST = { map: 258, name: "Troll Broodnest" };
export const LEGUMULYTE: Target = {
  image: "ui/map/world-6/troll-broodnest/legumulyte_feet",
};

/** Where a click on the ledge counts, on the Frame. */
const REACH = { left: 10, right: 950, top: 65, bottom: 500 } as const;
/** Longer than a slow game takes to show a click (#292, #314). */
const SHOWS_MS = 3500;
/** The walk down to him. A guess. */
const WALKS_MS = 30_000;

const isBy = (at: LiveWhereabouts): boolean =>
  isOnMap(at) && at.isSettled && at.trader?.isBy === true;
const canWalk = (at: LiveWhereabouts): boolean =>
  isOnMap(at) &&
  at.isSettled &&
  at.trader !== null &&
  at.trader.at.x >= REACH.left &&
  at.trader.at.x <= REACH.right &&
  at.trader.at.y >= REACH.top &&
  at.trader.at.y <= REACH.bottom;
/** Where a click brings the character nearer, when his ledge takes none. */
const nearerFrom = (at: LiveWhereabouts): Point | null =>
  isOnMap(at) && at.isSettled && !canWalk(at)
    ? (at.trader?.nearer ?? null)
    : null;

/** Clicks where `to` says, once the window has its size, and waits while the
 *  character moves. */
const walk = async (
  { game, wait, now }: TripDeps,
  to: (at: LiveWhereabouts) => Point | null,
  isDone: (at: LiveWhereabouts) => boolean
): Promise<void> => {
  // Brings the Game window to its size, which the point is for. A click that is
  // wrong here only walks somewhere else.
  await game.look(LEGUMULYTE);
  const at = await game.whereabouts();
  const point = at && to(at);
  if (!point) {
    return;
  }
  await game.click(point);
  // As long as the character moves, the click landed.
  let last = -1;
  let movedAt = now();
  await readUntil(
    { game, wait, now },
    (next) => {
      const away = next.trader?.away ?? -1;
      if (away !== last || next.trader?.isHeading) {
        last = away;
        movedAt = now();
      }
      return isDone(next) || now() - movedAt >= SHOWS_MS;
    },
    WALKS_MS
  );
};

const PLANNED = {
  at: { x: 150, y: 450 },
  isBy: false,
  isHeading: false,
  away: 500,
};

export const LEGUMULYTE_LEDGE: WayIn = {
  name: "Legumulyte",
  isThere: isBy,
  from: { ...BROODNEST, shows: { trader: PLANNED } },
  spotOf: (at) => `${canWalk(at)} ${at.trader?.isBy}`,
  progressOf: ({ trader }) => JSON.stringify(trader),
  steps: (deps) => [
    {
      // His ledge is out of the window from the right of the map.
      name: "walk nearer to Legumulyte",
      cost: (at) => (nearerFrom(at) === null ? null : COST.walk),
      // With AUTO on, the game takes no click for a walk.
      needs: { auto: "off" },
      after: (at) => ({ ...at, trader: PLANNED }),
      make: () =>
        walk(
          deps,
          nearerFrom,
          (at) => canWalk(at) && at.trader?.isHeading === false
        ),
    },
    {
      name: "walk to Legumulyte",
      cost: (at) => (canWalk(at) ? COST.walk : null),
      needs: { auto: "off" },
      after: (at) => ({ ...at, trader: { ...at.trader!, isBy: true } }),
      make: () =>
        walk(deps, (at) => (canWalk(at) ? at.trader!.at : null), isBy),
    },
  ],
};
