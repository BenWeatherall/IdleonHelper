import type { Game } from "../../game/game";
import { logger } from "../../utils/logger";
import { sendUntil } from "../_shared/send-until";
import {
  ALCHEMY_BREWING_BG,
  ALCHEMY_BREWING_OFF,
  ALCHEMY_EXIT,
  ALCHEMY_TAB,
} from "../world2/alchemy-upgrade/alchemy-upgrade-constants";
import { codex } from "./codex";
import { navigateTo, openPanel } from "./helpers";

/** Half a tab: its image is on it when seen this near. */
const TAB_REACH = 25;

const toAlchemy = async (game: Game): Promise<boolean> =>
  openPanel("alchemy", ALCHEMY_EXIT, game, (game) =>
    navigateTo(ALCHEMY_EXIT, ALCHEMY_TAB, codex.toQuikRef, game, "Alchemy")
  );

/** The game says which tab is open (ADR 0080); the images only without it. */
const toBrewing = async (game: Game): Promise<boolean> => {
  if ((await game.alchemy()) === null) {
    return navigateTo(
      ALCHEMY_BREWING_BG,
      ALCHEMY_BREWING_OFF,
      toAlchemy,
      game,
      "Brewing"
    );
  }
  if (!(await toAlchemy(game))) {
    return false;
  }
  const isBrewing = async () => {
    const at = await game.alchemy();
    return at !== null && at.isOpen && at.tab === "brewing";
  };
  if (await isBrewing()) {
    return true;
  }
  const seen = await game.waitFor({ image: ALCHEMY_BREWING_OFF });
  return sendUntil(
    // Every read of the Game stops a cancelled Run.
    { wait: (ms) => Bun.sleep(ms), now: Date.now },
    {
      send: async () => {
        const at = await game.alchemy();
        if (!at?.isOpen || at.tab === "brewing") {
          return;
        }
        const { x, y } = at.brewingAt;
        if (
          seen.some(
            ({ point }) =>
              Math.abs(point.x - x) <= TAB_REACH &&
              Math.abs(point.y - y) <= TAB_REACH
          )
        ) {
          await game.click(at.brewingAt);
        } else {
          logger.warn(
            `no click: the game has the Brewing tab at ${x},${y}, but its image is not seen there`
          );
        }
      },
      isDone: isBrewing,
    }
  );
};

export const alchemy = { toAlchemy, toBrewing } as const;
