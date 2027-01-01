// Opens the panels that many Scripts start from, by what the game says of itself
// (ADR 0123, 0200). They open from any map and any known screen.

import type { Game } from "../../game/game";
import { logger } from "../../utils/logger";
import { exitOf, goTo } from "./location/go-to";
import { QUICK_REF_TAB } from "./location/panels";
import { followWayIn } from "./location/way-in";
import type { TripDeps, TripEnd } from "./trip";

export type Panel =
  | "items"
  | "map"
  | "players"
  | "codex"
  | "quick ref"
  | "cards"
  | "storage"
  | "alchemy";

/** Goes to the panel; "cannot tell" when the images are to find the way: with
 *  no debug port, or from a screen that is not known. */
export const openByData = (game: Game, panel: Panel): Promise<TripEnd> => {
  const deps: TripDeps = {
    game,
    log: (level, msg) => logger[level](`to ${panel}: ${msg}`),
    // Every read of the Game stops a cancelled Run.
    wait: (ms) => Bun.sleep(ms),
    now: Date.now,
    closeMessage: async () => {},
    closePanels: async () => {},
  };
  return panel === "quick ref"
    ? followWayIn(deps, QUICK_REF_TAB, exitOf)
    : goTo(deps, panel);
};
