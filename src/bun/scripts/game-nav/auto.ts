import type { Game, HsvMatcher, Point } from "../../game/game";
import { logger } from "../../utils/logger";
import type { Teleporter } from "./teleport";
import { GAME_MENU, GameMenuOpen, keepMenuFrame } from "./world-map";

const AUTO_MATCHER: HsvMatcher = {
  kind: "hsv",
  lower: { h: 0, s: 0, v: 128 },
  upper: { h: 192, s: 255, v: 255 },
};

const AUTO_THRESHOLD = 0.85;

/** Half the button: its image is on it when seen this near. */
const BUTTON_REACH = 30;

const AUTO_CLICKS = 3;
/** How long the button may take to show a click. Seen live (#411): two clicks
 *  did not show within half a second. */
const AUTO_SHOWS_MS = 2000;
const AUTO_POLL_MS = 150;
/** When a map has loaded, the button is seen later than the game tells of
 *  AUTO: seen live in a boss room (ADR 0123). */
const AUTO_APPEARS_MS = 5000;

class AutoNotSeen extends Error {}

type AutoSeen = { state: "on" | "off"; at: Point };

const seeAuto = async (game: Pick<Game, "look">): Promise<AutoSeen> => {
  const visible = await game.look({
    on: {
      image: "ui/auto/auto_on",
      matcher: AUTO_MATCHER,
      threshold: AUTO_THRESHOLD,
    },
    off: {
      image: "ui/auto/auto_off",
      matcher: AUTO_MATCHER,
      threshold: AUTO_THRESHOLD,
    },
    menu: GAME_MENU,
  });

  // Whether the menu covers or dims the button is unknown (docs/game-input.md)
  if (visible.menu.length > 0) {
    await keepMenuFrame(game, "over-auto", visible.menu, (level, msg) =>
      logger[level](msg)
    );
    throw new GameMenuOpen("AUTO cannot be told: the game menu is open");
  }
  const [on] = visible.on;
  const [off] = visible.off;
  if (on) {
    return { state: "on", at: on.point };
  }
  if (off) {
    return { state: "off", at: off.point };
  }
  throw new AutoNotSeen(
    "auto button not visible - neither auto_on nor auto_off found"
  );
};

/** Whether AUTO is on, by the game's own state (ADR 0079), which holds under the
 *  game menu too; else by its button. Throws then when that is not visible, and
 *  while the game menu is open. */
export const readAuto = async (
  game: Pick<Game, "look"> & Partial<Pick<Game, "whereabouts">>
): Promise<"on" | "off"> =>
  (await game.whereabouts?.())?.auto ?? (await seeAuto(game)).state;

export const setAuto = async (
  target: "on" | "off",
  game: Game
): Promise<void> => {
  const told = await game.whereabouts();
  if (told?.auto === target) {
    logger.log(`Auto already ${target}`);
    return;
  }
  const { state, at } = await seeAuto(game);
  if (state === target) {
    if (told?.auto) {
      throw new Error(
        `auto: the game has it ${told.auto}, but its button shows ${state}`
      );
    }
    logger.log(`Auto already ${target}`);
    return;
  }
  const button = told?.bar.auto;
  if (
    button &&
    (Math.abs(button.x - at.x) > BUTTON_REACH ||
      Math.abs(button.y - at.y) > BUTTON_REACH)
  ) {
    throw new Error(
      `auto: the game has its button at ${button.x},${button.y}, but it is seen at ${at.x},${at.y}`
    );
  }
  await game.click(at);
  logger.log(`Auto toggled to ${target}`);
};

/** Sets AUTO and looks that it is so. A click switches AUTO over, and the
 *  button may show it late: another click too soon would undo the first. */
export const keepAuto = async (
  { game, wait, now }: Pick<Teleporter, "game" | "wait" | "now">,
  state: "on" | "off",
  maxClicks = AUTO_CLICKS
): Promise<void> => {
  const onceSeen = async <T>(run: () => Promise<T>): Promise<T> => {
    for (const end = now() + AUTO_APPEARS_MS; ;) {
      try {
        return await run();
      } catch (error) {
        // Nothing was clicked, so it can be done again.
        if (!(error instanceof AutoNotSeen) || now() >= end) {
          throw error;
        }
      }
      await wait(AUTO_POLL_MS);
    }
  };
  if ((await onceSeen(() => readAuto(game))) === state) {
    return;
  }
  for (let clicks = 0; clicks < maxClicks; clicks++) {
    await onceSeen(() => setAuto(state, game));
    const end = now() + AUTO_SHOWS_MS;
    do {
      await wait(AUTO_POLL_MS);
      if ((await onceSeen(() => readAuto(game))) === state) {
        return;
      }
    } while (now() < end);
  }
  throw new Error(
    `AUTO could not be turned ${state}: ${maxClicks} ${maxClicks === 1 ? "click" : "clicks"} did not show`
  );
};
