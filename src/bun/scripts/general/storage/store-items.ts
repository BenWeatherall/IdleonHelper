import { delay, logger } from "../../../utils/index";
import { always, defineScript } from "../../define-script";
import { navigation } from "../../game-nav/index";
import { storeByData } from "./store-by-data";

const DEPOSIT_ALL = "ui/codex/quik-ref/storage/deposit_all";

export default defineScript({
  id: "general.storeItems.run",
  name: "Store Items",
  startsOver: always,
  run: async ({ token, game }) => {
    token.throwIfCancelled();
    logger.log("Store items script: navigating to Storage...");
    if (!(await navigation.quickRef.toStorage(game))) {
      throw new Error("Storage did not open");
    }
    if ((await game.bags()) !== null) {
      await storeByData({
        game,
        log: (level, msg) => logger[level](`store items: ${msg}`),
        wait: (ms) => delay(ms, token),
        now: Date.now,
      });
      // Closes Storage.
      if ((await game.clickWhenSeen({ image: "ui/items" })) === null) {
        logger.log("Failed to click ui/items button");
      }
      return;
    }
    const failed: string[] = [];

    // Check if deposit_all.png is visible (quick check with 100ms timeout)
    token.throwIfCancelled();
    logger.log("Checking if deposit_all button is visible...");
    const isDepositAllVisible = await game.look({ image: DEPOSIT_ALL });

    if (isDepositAllVisible.length > 0) {
      logger.log("deposit_all button is visible, clicking it...");
      const clicked =
        (await game.clickWhenSeen({ image: DEPOSIT_ALL })) !== null;
      if (!clicked) {
        failed.push("deposit all");
      }
    } else {
      logger.log(
        "deposit_all button not visible, clicking info.png to open info screen..."
      );
      const infoClicked =
        (await game.clickWhenSeen({
          image: "ui/codex/quik-ref/storage/info",
        })) !== null;
      if (infoClicked) {
        logger.log("Info screen opened, now clicking deposit_all...");
        const depositAllClicked =
          (await game.clickWhenSeen({ image: DEPOSIT_ALL })) !== null;
        if (!depositAllClicked) {
          failed.push("deposit all");
        }
      } else {
        failed.push("deposit all");
      }
    }

    // Click deposit_cash.png
    token.throwIfCancelled();
    logger.log("Clicking deposit_cash button...");
    const depositCashClicked =
      (await game.clickWhenSeen({
        image: "ui/codex/quik-ref/storage/deposit_cash",
      })) !== null;
    if (!depositCashClicked) {
      failed.push("deposit cash");
    }

    // Click deposit_cash_max.png
    token.throwIfCancelled();
    logger.log("Clicking deposit_cash_max button...");
    const depositCashMaxClicked =
      (await game.clickWhenSeen({
        image: "ui/codex/quik-ref/storage/deposit_cash_max",
      })) !== null;
    if (!depositCashMaxClicked) {
      failed.push("the most cash");
    }

    // Click ui/items.png
    token.throwIfCancelled();
    logger.log("Clicking ui/items button...");
    const itemsClicked =
      (await game.clickWhenSeen({ image: "ui/items" })) !== null;
    if (!itemsClicked) {
      logger.log("Failed to click ui/items button");
    }

    if (failed.length > 0) {
      throw new Error(`Not stored, button not found: ${failed.join(", ")}`);
    }
  },
});
