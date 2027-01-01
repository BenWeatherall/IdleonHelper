// Opens a Game-node for a Script, by what the game says of itself (ADR 0123,
// 0200).

import type { Game } from "../../game/game";
import { logger } from "../../utils/logger";
import { type Destination, exitOf, goTo } from "./location/go-to";
import { QUICK_REF_TAB } from "./location/panels";
import { followWayIn } from "./location/way-in";
import type { TripDeps, TripEnd } from "./trip";

export type Panel = Destination | "quick ref";

/** Goes there; "cannot tell" when the images are to find the way: with
 *  no debug port, or from a screen that is not known. */
export const openByData = (
  game: Game,
  panel: Panel,
  {
    mayUse,
    // Every read of the Game stops a cancelled Run.
    wait = (ms) => Bun.sleep(ms),
    now = Date.now,
  }: { mayUse?: number } & Partial<Pick<TripDeps, "wait" | "now">> = {}
): Promise<TripEnd> => {
  const deps: TripDeps = {
    game,
    log: (level, msg) => logger[level](`to ${panel}: ${msg}`),
    wait,
    now,
    closeMessage: async () => {},
    closePanels: async () => {},
  };
  return panel === "quick ref"
    ? followWayIn(deps, QUICK_REF_TAB, exitOf)
    : goTo(deps, panel, { mayUse });
};
