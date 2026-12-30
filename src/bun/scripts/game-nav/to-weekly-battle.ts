// The way to the Weekly Battle from any map, planned by what the game says of
// itself (ADR 0123): close what is open, teleport to the World 2 town, get the
// boss in the window, and click it. It opens at once, wherever the character
// stands.
//
// The boss is another one each week, so no image is a second source here. A
// click that is wrong only walks somewhere else in the town.

import type { LiveWhereabouts } from "../../game/game";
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

const TOWN = { map: 50, name: "World 2 town" };
/** Where the boss is planned to be after a teleport or a walk. */
const IN_MIDDLE = { x: MIDDLE_X, y: 270 } as const;
/** Longer than a slow game takes to show a click (#292, #314). */
const SHOWS_MS = 3500;

const isWeekly = (at: LiveWhereabouts): boolean =>
  at.screen?.name === "weekly battle";
const isReady = (at: LiveWhereabouts): boolean => at.isSettled || isWeekly(at);
const isBossInView = (at: LiveWhereabouts): boolean =>
  at.weeklyBoss !== null && isInView(at.weeklyBoss.at);
const canClick = (at: LiveWhereabouts): boolean =>
  isOnMap(at) && at.isSettled && isBossInView(at);
/** A walk brings it nearer: it is out to a side. */
const isAside = (at: LiveWhereabouts): boolean =>
  at.weeklyBoss !== null &&
  !isInView({ x: at.weeklyBoss.at.x, y: IN_MIDDLE.y });

export const goToWeeklyBattle = async (
  deps: TripDeps,
  /** Teleports the trip may use up; free ones do not count. */
  { mayUse = 1 }: { mayUse?: number } = {}
): Promise<TripEnd> => {
  const { game } = deps;
  // Without the debug port nobody waits.
  const start = await game.whereabouts();
  if (start === null) {
    return "cannot tell";
  }
  const inView: LiveWhereabouts["weeklyBoss"] = { at: IN_MIDDLE };
  const teleport = townTeleport(deps, {
    town: TOWN,
    mayUse,
    start,
    isReady,
    arrived: (at) => ({ ...at, map: TOWN.map, weeklyBoss: inView }),
  });

  const moves: readonly Move<LiveWhereabouts>[] = [
    closeWhatIsOpen(deps, (at) => !isOnMap(at) && !isWeekly(at)),
    // Escape and the walk are lost while the game takes no keys.
    openCodex(deps, (at) => !isWeekly(at) && !at.takesKeys),
    closeCodex(deps),
    teleport.move,
    {
      name: "walk towards the weekly boss",
      cost: (at) =>
        isOnMap(at) && at.takesKeys && isAside(at) ? COST.walk : null,
      after: (at) => ({ ...at, weeklyBoss: inView }),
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

  const placeOf = ({
    map,
    screen,
    takesKeys,
    weeklyBoss: boss,
  }: LiveWhereabouts): string =>
    `${map} ${screen?.name} ${takesKeys} ${boss !== null && isInView(boss.at)}`;
  return followTrip(deps, {
    isThere: isWeekly,
    isReady,
    moves,
    placeOf,
    progressOf: (at) =>
      `${placeOf(at)} ${Math.round((at.weeklyBoss?.at.x ?? 0) / 50)}`,
    onNoWay: (at) => teleport.sayNoWay(at, "the Weekly Battle"),
  });
};
