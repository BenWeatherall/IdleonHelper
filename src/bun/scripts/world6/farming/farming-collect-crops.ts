import { getClickOptionsFromPreset } from "../../../game/game-defaults";
import { delay } from "../../../utils/cancellation-token";
import { logger } from "../../../utils/index";
import { defineScript } from "../../define-script";
import { otherScreen } from "../../game-nav/ask-screen";
import { collectByData } from "./collect-by-data";
import {
  buildOvergrowthRegions,
  FARMING_GRID,
  MIN_OVERGROWTH_MULTIPLIER,
  OVERGROWTH_MATCHER,
  OVERGROWTH_TEMPLATES,
} from "./farming-constants";
import { openFarming } from "./open-farming";

const CLOSED_POLL_MS = 500;

const parseMultiplier = (match: string): number => {
  const digits = match.replace(/\D+/g, "");
  const num = Number.parseInt(digits, 10);
  return Number.isNaN(num) ? 0 : num;
};

export default defineScript<[number]>({
  id: "world6.farming.farmingCollectCrops",
  name: "Farming - Collect Crops",
  run: async ({ token, game, args }) => {
    const [minOvergrowth] = args;
    const minMultiplier =
      minOvergrowth === 0
        ? 0
        : Math.max(2 ** minOvergrowth, MIN_OVERGROWTH_MULTIPLIER);
    const opened = await openFarming(game, token, (level, msg) =>
      logger[level](`farming-collect-crops - ${msg}`)
    );
    const isTold = (await game.farming()) !== null;
    if (opened === "barred" || (opened === "closed" && isTold)) {
      throw new Error("Farming did not open");
    }
    if (isTold) {
      const asked = minOvergrowth === 0 ? 0 : 2 ** minOvergrowth;
      logger.log(
        `farming-collect-crops - collecting ${asked === 0 ? "every grown plot" : `overgrowth >= ${asked}x`}, by the game's own state`
      );
      await collectByData(
        { game, wait: (ms) => delay(ms, token), now: Date.now },
        asked
      );
    }

    const label = minOvergrowth === 0 ? "0x" : `${minMultiplier}x`;
    logger.log(`farming-collect-crops - collecting overgrowth >= ${label}`);

    const regions = buildOvergrowthRegions();
    const clickOptions = getClickOptionsFromPreset("8x");

    let wasClosed = false;
    while (true) {
      token.throwIfCancelled();

      // The points are fixed: on another screen they would click its buttons.
      const isClosed = (await otherScreen(game, "farming")) !== null;
      if (isClosed) {
        if (!wasClosed) {
          logger.log("farming-collect-crops - waiting: Farming is not open");
        }
        wasClosed = true;
        await delay(CLOSED_POLL_MS, token);
        continue;
      }
      wasClosed = false;

      const results = await game.classify({
        regions,
        templates: OVERGROWTH_TEMPLATES,
        matcher: OVERGROWTH_MATCHER,
      });

      const matches = results
        .map((r, regionIndex) => ({ image: r.image, regionIndex }))
        .filter(
          (r) => r.image !== null && parseMultiplier(r.image) >= minMultiplier
        );

      if (matches.length === 0) {
        continue;
      }

      logger.log(
        `farming-collect-crops - found ${matches.length} crops >= ${label}`
      );

      for (const match of matches) {
        token.throwIfCancelled();
        const col = match.regionIndex % FARMING_GRID.COLUMNS;
        const row = Math.floor(match.regionIndex / FARMING_GRID.COLUMNS);
        const cropX = FARMING_GRID.FIRST_POSITION.x + col * FARMING_GRID.X_STEP;
        const cropY = FARMING_GRID.FIRST_POSITION.y + row * FARMING_GRID.Y_STEP;

        logger.log(
          `farming-collect-crops - clicking ${match.image!} at [${row},${col}]`
        );
        await game.click({ x: cropX, y: cropY }, clickOptions);
      }
    }
  },
});
