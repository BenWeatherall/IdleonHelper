// The way to Legumulyte in the Troll Broodnest from any map, planned by what
// the game says of itself (ADR 0080): close what is open, teleport there, turn
// AUTO off, and click his ledge. A ticket dropped from that ledge is his.

import type { LiveWhereabouts, Target } from "../../game/game";
import type { Move } from "../_shared/route/route";
import { keepAuto } from "./auto";
import { closeCodex, openCodex } from "./quick-ref-moves";
import { COST, townTeleport } from "./town-moves";
import {
  closeWhatIsOpen,
  followTrip,
  isOnMap,
  readUntil,
  type TripDeps,
  type TripEnd,
} from "./trip";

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

const isReady = (at: LiveWhereabouts): boolean => at.isSettled;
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

export const goToTrader = async (
  deps: TripDeps,
  /** Teleports the trip may use up; free ones do not count. */
  { mayUse = 1 }: { mayUse?: number } = {}
): Promise<TripEnd> => {
  const { game, now } = deps;
  const start = await game.whereabouts();
  if (start === null) {
    return "cannot tell";
  }
  const teleport = townTeleport(deps, {
    town: BROODNEST,
    mayUse,
    start,
    isReady,
    arrived: (at) => ({
      ...at,
      map: BROODNEST.map,
      trader: {
        at: { x: 150, y: 450 },
        isBy: false,
        isHeading: false,
        away: 500,
      },
    }),
  });

  const moves: readonly Move<LiveWhereabouts>[] = [
    closeWhatIsOpen(deps, (at) => !isOnMap(at)),
    // Escape is lost while the game takes no keys.
    openCodex(deps, (at) => !at.takesKeys),
    closeCodex(deps),
    teleport.move,
    {
      // With it on, the game takes no click for a walk.
      name: "turn AUTO off",
      cost: (at) =>
        isOnMap(at) && at.map === BROODNEST.map && at.auto === "on"
          ? COST.small
          : null,
      after: (at) => ({ ...at, auto: "off" }),
      make: () => keepAuto(deps, "off"),
    },
    {
      name: "walk to Legumulyte",
      cost: (at) => (canWalk(at) && at.auto !== "on" ? COST.walk : null),
      after: (at) => ({ ...at, trader: { ...at.trader!, isBy: true } }),
      make: async () => {
        // Brings the Game window to its size, which the point is for. A click
        // that is wrong here only walks somewhere else.
        await game.look(LEGUMULYTE);
        const at = await game.whereabouts();
        if (at === null || !canWalk(at)) {
          return;
        }
        await game.click(at.trader!.at);
        // As long as the character moves, the click landed.
        let last = -1;
        let movedAt = now();
        await readUntil(
          deps,
          (next) => {
            const away = next.trader?.away ?? -1;
            if (away !== last || next.trader?.isHeading) {
              last = away;
              movedAt = now();
            }
            return isBy(next) || now() - movedAt >= SHOWS_MS;
          },
          WALKS_MS
        );
      },
    },
  ];

  return followTrip(deps, {
    isThere: isBy,
    isReady,
    moves,
    placeOf: ({ map, screen, trader, auto, takesKeys }) =>
      `${map} ${screen?.name} ${takesKeys} ${auto} ${trader?.isBy}`,
    progressOf: ({ map, screen, trader, auto, takesKeys }) =>
      `${map} ${screen?.name} ${takesKeys} ${auto} ${JSON.stringify(trader)}`,
    onNoWay: (at) => teleport.sayNoWay(at, "Legumulyte"),
  });
};
