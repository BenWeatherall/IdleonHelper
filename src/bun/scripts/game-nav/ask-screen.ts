// Whether a Script's screen is open, by the game's own state (ADR 0079).

import type { Game, OpenScreen } from "../../game/game";

type Name = OpenScreen["name"];

const POLL_MS = 100;

/** The name of another screen that is open instead; null when it is the right
 *  one, and when it cannot be told. */
export const otherScreen = async (
  game: Pick<Game, "openScreen">,
  name: Name
): Promise<Name | null> => {
  const screen = await game.openScreen();
  return screen === null || screen.name === name ? null : screen.name;
};

/** Stops before any input when the game says that another screen is open. */
export const mustBeOpen = async (
  game: Pick<Game, "openScreen">,
  name: Name
): Promise<void> => {
  const other = await otherScreen(game, name);
  if (other !== null) {
    throw new Error(
      `The ${name} screen is not open: the game has ${other === "none" ? "no screen" : other} open`
    );
  }
};

/** Waits until it is open. Null when it cannot be told: the images say then. */
export const waitUntilOpen = async (
  game: Pick<Game, "openScreen">,
  name: Name,
  timeoutMs = 3500
): Promise<boolean | null> => {
  for (const end = Date.now() + timeoutMs; ;) {
    const isLast = Date.now() >= end;
    const screen = await game.openScreen();
    if (screen === null) {
      return null;
    }
    if (screen.name === name || isLast) {
      return screen.name === name;
    }
    await Bun.sleep(POLL_MS);
  }
};
