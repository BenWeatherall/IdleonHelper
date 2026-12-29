import { setState } from "../../../state-hub";
import { delay, logger } from "../../../utils/index";
import { defineScript } from "../../define-script";
import { keepAuto } from "../../game-nav/auto";
import { selectCardPreset } from "../../general/cards/card-select-preset";
import { closeMenu } from "../../keys";
import type { FightDeps } from "./emperor-fight";
import { farmEmperor, type Phase } from "./farm-emperor";

const setRunning = (phase: Phase, iteration: number, total: number): void => {
  setState("w6BossFarmer", { running: true, phase, iteration, total });
};

const setIdle = (): void => {
  setState("w6BossFarmer", {
    running: false,
    phase: "idle",
    iteration: 0,
    total: 0,
  });
};

export default defineScript<[number | null, boolean, number]>({
  id: "world6.bossFarmer.run",
  name: "W6 Boss Farmer",
  run: async ({ token, game, args: [presetSlot, skipReset, attempts] }) => {
    logger.log(
      `W6 Boss Farmer: starting (presetSlot=${presetSlot ?? "skip"}, skipReset=${skipReset}, attempts=${attempts})`
    );
    if (attempts <= 0) {
      logger.log("W6 Boss Farmer: no attempts available, aborting");
      return;
    }
    const wait = (ms: number) => delay(ms, token);
    const start = await game.emperor();
    if (start && start.place !== "castle" && start.place !== "banner") {
      throw new Error(
        "Not at the Emperor's castle. Stand on the platform next to his banner"
      );
    }
    const fight: FightDeps = {
      game,
      wait,
      now: Date.now,
      asksGame: start !== null,
    };
    setRunning("preparing", 0, attempts);
    try {
      // One-time setup before the loop
      await keepAuto(fight, "off");
      if (presetSlot !== null) {
        await selectCardPreset(presetSlot, token, game);
        await closeMenu(game, token);
      }

      await farmEmperor(fight, {
        skipReset,
        attempts,
        onPhase: (phase, iteration) => setRunning(phase, iteration, attempts),
        onRounds: (mean) => {
          if (presetSlot !== null) {
            setState("emperorFight", { slot: presetSlot, ...mean });
          }
        },
      });
      logger.log("W6 Boss Farmer: all attempts consumed, stopping");
    } finally {
      setIdle();
    }
  },
});
