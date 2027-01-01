import type { Game } from "../game/game";
import { type CancellationToken, delay } from "../utils/cancellation-token";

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

/** Whether the game says that nothing is open over the map: an Escape would open
 *  the game menu then. False also when it cannot be told. */
export const isNothingOpen = async (
  game: Pick<Game, "openScreen">
): Promise<boolean> => (await game.openScreen())?.name === "none";

// Press ESCAPE then wait for the menu close animation to settle. Use this
// at the end of any flow that returns control to the world view, so the
// next script's screen-grab is not racing the closing animation.
// It closes all that is open: for a popup within a screen, press the key alone.
/** For who has seen something open. */
export const escape = async (
  game: Game,
  token: CancellationToken
): Promise<void> => {
  await pressKey("ESCAPE", game);
  await delay(CLOSE_MENU_SETTLE_MS, token);
};

/** The same, but sends nothing when the game says that nothing is open. */
export const closeMenu = async (
  game: Game,
  token: CancellationToken
): Promise<void> => {
  if (!(await isNothingOpen(game))) {
    await escape(game, token);
  }
};
