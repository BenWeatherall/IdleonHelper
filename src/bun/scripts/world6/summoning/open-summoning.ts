// Opens Summoning from wherever the character is: the way planned by the game's
// own state first (ADR 0123), and the images when that cannot tell or did not
// get there.

import type { Game } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { closeLavaMessage } from "../../game-nav/lava-message";
import { goTo } from "../../game-nav/location/go-to";
import { TABLE, tableBy } from "../../game-nav/location/things";
import type { TripDeps } from "../../game-nav/trip";
import { closePanels } from "../../game-nav/world-map";
import {
  BEGIN_MATCH,
  INFINITY_ICON,
  INIT_CONFIRM_TIMEOUT_MS,
  UI_MATCHER,
} from "./summoning-constants";

const ui = (image: string) => ({ image, matcher: UI_MATCHER });
/** The images see the table only in the World 6 town. */
const TABLE_MS = 2000;

/** Throws when it does not open. */
export const openSummoning = async (
  game: Game,
  token: CancellationToken,
  log: TripDeps["log"]
): Promise<void> => {
  const trip = await goTo(
    {
      game,
      log,
      wait: (ms) => delay(ms, token),
      now: Date.now,
      closeMessage: () => closeLavaMessage(game, token, log),
      closePanels: () => closePanels(game, token, log),
    },
    "summoning"
  );
  if (trip === "there") {
    return;
  }
  if (trip === "barred") {
    throw new Error("There is no way to Summoning from here");
  }
  if (trip === "failed") {
    log("warn", "going by the images instead");
  }
  const seen = await game.look({
    infinity: ui(INFINITY_ICON),
    begin: ui(BEGIN_MATCH),
  });
  if (seen.infinity.length > 0 || seen.begin.length > 0) {
    return;
  }
  const [figure] = await game.waitFor(TABLE, { timeoutMs: TABLE_MS });
  if (figure) {
    await game.click(tableBy(figure.point));
    const panel = await game.waitFor(ui(INFINITY_ICON), {
      timeoutMs: INIT_CONFIRM_TIMEOUT_MS,
    });
    if (panel.length > 0) {
      return;
    }
  }
  throw new Error("Summoning did not open");
};
