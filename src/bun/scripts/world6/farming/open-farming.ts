// Opens Farming from wherever the character is: the way planned by the game's
// own state first (ADR 0123), and the images when that cannot tell or did not
// get there. They keep the last word on whether it is open.

import type { Game } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { closeLavaMessage } from "../../game-nav/lava-message";
import { goTo } from "../../game-nav/location/go-to";
import { FARM } from "../../game-nav/location/things";
import type { TripDeps } from "../../game-nav/trip";
import { closePanels } from "../../game-nav/world-map";

const BAG = { image: "ui/map/world-6/town/farming/compost_bag" };
/** The images see the farm only in the World 6 town. */
const FARM_MS = 2000;
const WALK_MS = 10_000;

/** "barred": there is no way, and none is to be tried. "closed": not opened. */
export type FarmingOpened = "open" | "closed" | "barred";

export const openFarming = async (
  game: Game,
  token: CancellationToken,
  log: TripDeps["log"]
): Promise<FarmingOpened> => {
  const trip = await goTo(
    {
      game,
      log,
      wait: (ms) => delay(ms, token),
      now: Date.now,
      closeMessage: () => closeLavaMessage(game, token, log),
      closePanels: () => closePanels(game, token, log),
    },
    "farming"
  );
  if (trip === "barred") {
    return "barred";
  }
  if (trip === "there") {
    if ((await game.waitFor(BAG)).length > 0) {
      return "open";
    }
    // The farm's click would land on a plot now.
    log("warn", "the game says Farming is open, but it is not seen");
    return "closed";
  }
  if (trip === "failed") {
    log("warn", "going by the images instead");
  }
  if ((await game.look(BAG)).length > 0) {
    return "open";
  }
  if ((await game.clickWhenSeen(FARM, { timeoutMs: FARM_MS })) === null) {
    return "closed";
  }
  return (await game.waitFor(BAG, { timeoutMs: WALK_MS })).length > 0
    ? "open"
    : "closed";
};
