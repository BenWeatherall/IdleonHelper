// The game's page drops every key while it has not the focus, and a click
// gives it that (docs/game-input.md).

import type { Game, LiveWhereabouts } from "../../game/game";
import { type CancellationToken, delay } from "../../utils/cancellation-token";
import {
  BOTTOM_BAR,
  findCodex,
  SHOWS,
  TAKES_CLICKS_MS,
} from "./quick-ref-moves";
import { readUntil } from "./trip";

const isCodex = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "codex";
const isClear = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "none";

/** Clicks on CODEX, sent again only while nothing came of the last one. */
const CLICKS = 3;

/**
 * Before an Escape that is to close whatever is open: a click on CODEX when the
 * game takes no keys. The Codex takes the place of the open screen, so use it
 * only where all is to be closed. "clear" when that click closed all there was,
 * as with the Codex open before: an Escape would open the game menu then.
 *
 * Without the debug port it cannot be told, and nothing is clicked.
 */
export const giveKeys = async (
  game: Game,
  token: CancellationToken,
  log: (level: "info" | "warn", msg: string) => void
): Promise<"escape" | "clear"> => {
  const before = await game.whereabouts();
  if (before === null || before.takesKeys) {
    return "escape";
  }
  const isDone = (at: LiveWhereabouts): boolean =>
    at.takesKeys && (isClear(at) || (isCodex(at) && !isCodex(before)));
  log("info", "click CODEX: the game takes no keys until it is clicked");
  for (let clicks = 0; clicks < CLICKS; clicks++) {
    const codex = await findCodex({ game, log }, await game.look(BOTTOM_BAR));
    if (typeof codex === "string") {
      log("warn", `the game takes no keys now, and ${codex}`);
      return "escape";
    }
    await game.click(codex);
    const after = await readUntil(
      { game, wait: (ms) => delay(ms, token), now: Date.now },
      isDone,
      SHOWS.timeoutMs
    );
    if (after !== null && isDone(after)) {
      if (isClear(after)) {
        return "clear";
      }
      await delay(TAKES_CLICKS_MS, token);
      return "escape";
    }
    if (after === null || after.takesKeys) {
      // Something else came of it: another click could undo that.
      return "escape";
    }
  }
  log("warn", `the game takes no keys after ${CLICKS} clicks on CODEX`);
  return "escape";
};
