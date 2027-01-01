import { setState } from "../../../state-hub";
import { delay } from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { always, defineScript } from "../../define-script";
import { navigation } from "../../game-nav/index";
import { closeMenu, pressKey } from "../../keys";
import { parseTimerToMs } from "./timer";
import { collectAll } from "./trap-panel";

const TIMER_HEADROOM_MS = 3000;

const intervalFromTimer = (timer: string): number =>
  parseTimerToMs(timer) + TIMER_HEADROOM_MS;

export default defineScript<[string]>({
  id: "world3.trapping.collectTraps",
  name: "Collect Traps",
  startsOver: always,
  recurring: {
    intervalFromArgs: ([timer]) => intervalFromTimer(timer),
  },
  run: async ({ token, game, args: [timer] }) => {
    const intervalMs = intervalFromTimer(timer);
    logger.log(`collect-traps - iteration (next in ${timer} + 3s headroom)`);

    setState("collectTraps", { endsAt: null });

    try {
      const eagleEyeFound = await navigation.openSkill(
        "trap totals",
        "ui/attacks/attack_eagle_eye",
        game,
        "Eagle Eye"
      );

      if (!eagleEyeFound) {
        throw new Error("Eagle Eye skill not found on attack bar");
      }

      await delay(500, token);

      if ((await game.traps()) !== null) {
        const collected = await collectAll({ game, token });
        logger.log(
          collected ? "Collected" : "No trap is full yet: nothing to collect"
        );
        await closeMenu(game, token);
        return;
      }

      logger.log("Looking for Collect All button...");
      const collected = await game.clickWhenSeen({
        image: "trapping/trapping_collect_all",
      });

      if (collected !== null) {
        await delay(500, token);
        logger.log("Closing with Escape...");
        await pressKey("ESCAPE", game);
        await delay(300, token);
      } else {
        const isOff = await game.look({
          image: "trapping/trapping_collect_all_off",
        });
        if (isOff.length > 0) {
          logger.log("Collecting not available yet!");
          await pressKey("ESCAPE", game);
          await delay(300, token);
        } else {
          await pressKey("ESCAPE", game);
          throw new Error("Collect All button not found");
        }
      }
    } finally {
      // Clear countdown when cancelled (pause or user remove) so stale timers
      // do not keep ticking. Otherwise show time until next iteration.
      setState("collectTraps", {
        endsAt: token.isCancelled() ? null : Date.now() + intervalMs,
      });
    }
  },
});
