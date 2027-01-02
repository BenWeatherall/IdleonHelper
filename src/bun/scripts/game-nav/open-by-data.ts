// Opens a Game-node for a Script, by what the game says of itself (ADR 0123,
// 0200).

import type { Game } from "../../game/game";
import { logger } from "../../utils/logger";
import { goTo } from "./location/go-to";
import type { Destination } from "./location/graph";
import type { TripDeps, TripEnd } from "./trip";

/** Goes there; "cannot tell" when the images are to find the way: with
 *  no debug port, or from a screen that is not known. */
export const openByData = (
  game: Game,
  panel: Destination,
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
  return goTo(deps, panel, { mayUse });
};
