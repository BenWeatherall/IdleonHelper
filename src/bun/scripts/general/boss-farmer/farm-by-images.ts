// Farms a boss by the image of Repeat alone: for when the game cannot be asked,
// and for the rooms that work in another way (King Doot, the Emperor).

import type { Game } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { FARM_TIMES, type FarmTimes, REPEAT } from "./farm-by-data";
import { createFightAuto } from "./fight-auto";

const TRIES = 3;
const POLL_MS = 225;

export const farmByImages = async (
  { game, token }: { game: Game; token: CancellationToken },
  total: number,
  onKill: (kills: number) => void,
  { lootMs, noDamageMs, clickShowsMs }: FarmTimes = FARM_TIMES
): Promise<void> => {
  const auto = createFightAuto({ game, token });
  const clickRepeat = async (kills: number): Promise<void> => {
    for (let i = 0; i < TRIES; i++) {
      const seen = (await game.look(REPEAT))[0];
      if (!seen) {
        return;
      }
      await game.click(seen.point);
      // The next fight starts without it.
      for (const end = Date.now() + clickShowsMs; Date.now() < end;) {
        await delay(POLL_MS, token);
        if ((await game.look(REPEAT)).length === 0) {
          return;
        }
      }
    }
    throw new Error(
      `Repeat was clicked ${TRIES} times and started no fight, after ${kills} of ${total} fights. Are there boss keys left?`
    );
  };

  for (let kills = 1; ; kills++) {
    logger.log(`Fight ${kills}/${total}: waiting for the repeat image...`);
    if ((await game.look(REPEAT)).length === 0) {
      await auto.turnOn();
    }
    const seen = await game.waitFor(REPEAT, {
      timeoutMs: noDamageMs,
      intervalMs: POLL_MS,
    });
    if (seen.length === 0) {
      throw new Error(
        `The Repeat button did not show up within ${Math.round(noDamageMs / 1000)} s, after ${kills - 1} of ${total} fights`
      );
    }
    logger.log("Found the repeat image. Waiting for loot...");
    await delay(lootMs, token);
    onKill(kills);
    if (kills >= total) {
      await auto.restore();
      return;
    }
    await clickRepeat(kills);
  }
};
