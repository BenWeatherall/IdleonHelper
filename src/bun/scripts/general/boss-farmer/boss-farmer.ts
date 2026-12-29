import type { Game } from "../../../game/game";
import { setState } from "../../../state-hub";
import type { CancellationToken } from "../../../utils/cancellation-token";
import { logger } from "../../../utils/index";
import { defineScript } from "../../define-script";
import { farmByData } from "./farm-by-data";
import { farmByImages } from "./farm-by-images";

const INITIAL_STATE = {
  avgIterationMs: 0,
  estimatedRemainingMs: 0,
};

export const runBossFarmerLoop = async ({
  token,
  game,
  total,
  logPrefix,
}: {
  token: CancellationToken;
  game: Game;
  total: number;
  logPrefix: string;
}): Promise<void> => {
  if (total <= 0) {
    logger.log(`${logPrefix}: no fights asked for.`);
    return;
  }
  logger.log(`${logPrefix}: starting ${total} fights...`);
  setState("bossFarmer", {
    iteration: 0,
    total,
    running: true,
    ...INITIAL_STATE,
  });

  let firstKillAt = 0;
  const onKill = (kills: number): void => {
    const now = Date.now();
    firstKillAt ||= now;
    // From kill to kill: the first fight may have been under way already.
    const avgIterationMs = kills > 1 ? (now - firstKillAt) / (kills - 1) : 0;
    setState("bossFarmer", {
      iteration: kills,
      total,
      running: true,
      avgIterationMs,
      estimatedRemainingMs: avgIterationMs * (total - kills),
    });
  };

  try {
    const place = (await game.boss())?.place;
    if (place === "none") {
      throw new Error(
        "Not at a boss. Open the boss's door in the game, or start in the fight"
      );
    }
    const farm =
      place === "door" || place === "room" ? farmByData : farmByImages;
    await farm({ game, token }, total, onKill);
    logger.log(`${logPrefix}: all ${total} fights complete.`);
  } finally {
    setState("bossFarmer", {
      iteration: 0,
      total: 0,
      running: false,
      ...INITIAL_STATE,
    });
  }
};

export default defineScript<[number]>({
  id: "general.bossFarmer.run",
  name: "Boss Farmer",
  run: ({ token, game, args: [totalIterations] }) =>
    runBossFarmerLoop({
      token,
      game,
      total: totalIterations,
      logPrefix: "Boss Farmer",
    }),
});
