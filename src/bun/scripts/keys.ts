import type { Game } from "../game/game";
import { type CancellationToken, delay } from "../utils/cancellation-token";
import { logger } from "../utils/logger";
import { giveKeys } from "./game-nav/give-keys";

export const Key = {
  ESCAPE: 0x1b,
  ENTER: 0x0d,
  SPACE: 0x20,
  TAB: 0x09,
  LEFT: 0x25,
  RIGHT: 0x27,
} as const;

export type KeyName = keyof typeof Key;

const CLOSE_MENU_SETTLE_MS = 250;

export const pressKey = (key: KeyName, game: Game): Promise<void> =>
  game.key(Key[key]);

// Press ESCAPE then wait for the menu close animation to settle. Use this
// at the end of any flow that returns control to the world view, so the
// next script's screen-grab is not racing the closing animation.
// It closes all that is open: for a popup within a screen, press the key alone.
export const closeMenu = async (
  game: Game,
  token: CancellationToken,
  log: (level: "info" | "warn", msg: string) => void = (level, msg) =>
    logger[level](msg)
): Promise<void> => {
  if ((await giveKeys(game, token, log)) === "clear") {
    return;
  }
  await pressKey("ESCAPE", game);
  await delay(CLOSE_MENU_SETTLE_MS, token);
};
