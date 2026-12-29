// AUTO for the boss fights: on in every fight, and back at the end to how the
// player had it.

import type { Game } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { keepAuto, readAuto } from "../../game-nav/auto";

const POLL_MS = 150;
/** When a room has loaded, the button is seen later than the game tells of
 *  AUTO. */
const SHOWS_MS = 5000;

export type FightAuto = {
  /** Turns AUTO on when it is not; throws when that cannot be done. */
  turnOn: () => Promise<void>;
  /** Turns AUTO off again if it was found off. */
  restore: () => Promise<void>;
};

export const createFightAuto = ({
  game,
  token,
}: {
  game: Game;
  token: CancellationToken;
}): FightAuto => {
  const deps = {
    game,
    wait: (ms: number) => delay(ms, token),
    now: Date.now,
  };
  let found: "on" | "off" | null = null;

  return {
    turnOn: async () => {
      for (const end = Date.now() + SHOWS_MS; ;) {
        try {
          const state = await readAuto(game);
          found ??= state;
          if (state === "off") {
            await keepAuto(deps, "on");
          }
          return;
        } catch (error) {
          token.throwIfCancelled();
          if (Date.now() >= end) {
            throw error;
          }
        }
        await delay(POLL_MS, token);
      }
    },
    restore: async () => {
      if (found !== "off") {
        return;
      }
      try {
        await keepAuto(deps, "off");
      } catch (error) {
        token.throwIfCancelled();
        // The fights are done: this must not make them look failed.
        logger.warn(`AUTO stays on: ${(error as Error).message}`);
      }
    },
  };
};
