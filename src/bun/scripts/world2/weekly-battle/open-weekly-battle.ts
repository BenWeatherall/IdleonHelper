// Opens the Weekly Battle from wherever the character is, by the game's own
// state (ADR 0123). No image can find the boss: it is another one each week.

import type { Game } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { closeLavaMessage } from "../../game-nav/lava-message";
import { goTo } from "../../game-nav/location/go-to";
import type { TripDeps } from "../../game-nav/trip";
import { closePanels } from "../../game-nav/world-map";

/** Throws when it does not open. */
export const openWeeklyBattle = async (
  game: Game,
  token: CancellationToken
): Promise<void> => {
  const log: TripDeps["log"] = (level, msg) =>
    logger[level](`weekly battle - ${msg}`);
  const trip = await goTo(
    {
      game,
      log,
      wait: (ms) => delay(ms, token),
      now: Date.now,
      closeMessage: () => closeLavaMessage(game, token, log),
      closePanels: () => closePanels(game, token, log),
    },
    "weekly battle"
  );
  if (trip !== "there") {
    throw new Error(
      trip === "barred"
        ? "There is no way to the Weekly Battle from here"
        : "The Weekly Battle did not open. Open it in the game, and run this again"
    );
  }
};
