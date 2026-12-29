import { getState, setState } from "../../../state-hub";
import { delay } from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { defineScript } from "../../define-script";
import { mustBeOpen } from "../../game-nav/ask-screen";
import { openWeeklyBattle } from "./open-weekly-battle";
import { mustBeSteps, playByData } from "./play-by-data";
import {
  fetchWeeklyBattleData,
  type WeeklyBattleData,
} from "./weekly-battle-data";

// Coordinate constants for weekly battle steps
const STEP_1_COORDS = { x: 613, y: 337 };
const STEP_2_COORDS = { x: 613, y: 398 };
const STEP_3_COORDS = { x: 613, y: 459 };

const onChangeCallbacks: Array<(data: WeeklyBattleData | null) => void> = [];

const notifyChange = (newData: WeeklyBattleData | null): void => {
  setState("weeklyBattle", {
    data: newData,
    fetchedAt: newData ? new Date().toISOString() : null,
  });
  for (const callback of onChangeCallbacks) {
    callback(newData);
  }
};

export const weeklyBattleFetch = async (): Promise<WeeklyBattleData> => {
  logger.log("Fetching weekly battle data...");
  const fetchedData = await fetchWeeklyBattleData();
  notifyChange(fetchedData);
  logger.log("Weekly battle data fetched successfully");
  return fetchedData;
};

export const weeklyBattleGet = async (): Promise<WeeklyBattleData | null> => {
  return getState("weeklyBattle").data;
};

export const weeklyBattleOnChange = (
  callback: (data: WeeklyBattleData | null) => void
): (() => void) => {
  onChangeCallbacks.push(callback);
  callback(getState("weeklyBattle").data);
  return () => {
    const index = onChangeCallbacks.indexOf(callback);
    if (index > -1) {
      onChangeCallbacks.splice(index, 1);
    }
  };
};

export default defineScript<[number[]]>({
  id: "world2.weeklyBattle.run",
  name: "Weekly Battle Run",
  run: async ({ args: [steps], game, token }) => {
    logger.log(`Weekly battle steps: ${steps.join(", ")}`);

    mustBeSteps(steps);
    if ((await game.weeklyBattle()) !== null) {
      await openWeeklyBattle(game, token);
      await playByData(
        { game, wait: (ms) => delay(ms, token), now: Date.now },
        steps
      );
      return;
    }

    await mustBeOpen(game, "weekly battle");

    logger.log("Checking weekly battle state (cooldown, restart, select)...");
    const state = await game.look({
      cooldown: { image: "weekly-battle/wait" },
      restart: { image: "weekly-battle/restart" },
      select: { image: "weekly-battle/select" },
    });

    // Step 1: Check if weekly battle is on cooldown
    if (state.cooldown.length > 0) {
      logger.log("Weekly battle is on cooldown - cannot proceed");
      return;
    }

    // Step 2: Check if restart is needed
    if (state.restart.length > 0) {
      logger.log("Restarting weekly battle...");

      await game.click(STEP_1_COORDS);
      logger.log("Weekly battle restarted successfully");
      // Re-check select screen after restart
      const isSelectVisibleAfterRestart = await game.waitFor({
        image: "weekly-battle/select",
      });
      if (isSelectVisibleAfterRestart.length === 0) {
        logger.error("Weekly battle select screen not found after restart");
        throw new Error("Weekly battle select screen not found");
      }
      logger.log("Select screen confirmed after restart");
    } else {
      // Step 3: Verify we're on the select screen (only if no restart was needed)
      if (state.select.length === 0) {
        logger.error("Weekly battle select screen not found");
        throw new Error("Weekly battle select screen not found");
      }
      logger.log("Select screen confirmed");
    }

    // Step 4: Execute steps by clicking coordinates
    logger.log(`Executing ${steps.length} steps...`);
    const stepCoords = [STEP_1_COORDS, STEP_2_COORDS, STEP_3_COORDS];

    for (const stepNumber of steps) {
      const coords = stepCoords[stepNumber - 1]!;
      logger.log(
        `Clicking step ${stepNumber} at coordinates (${coords.x}, ${coords.y})`
      );

      await game.click(coords);
    }
  },
});
