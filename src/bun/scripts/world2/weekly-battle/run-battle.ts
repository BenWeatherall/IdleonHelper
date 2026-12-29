// What the two Weekly Battle Scripts do; `weekly-battle.ts` gives them the
// planner's worker and the app's state.

import type { WeeklyBattlePlan } from "@/types/scripts";
import type { Game, LiveWeeklyBattle } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { openWeeklyBattle } from "./open-weekly-battle";
import { type PlanBattle, planFrom } from "./plan-from";
import { playByData } from "./play-by-data";

export type BattleTools = {
  plan: PlanBattle;
  onPlan: (plan: WeeklyBattlePlan) => void;
};

/** Every turn counts, so no image can stand in for the game's own state. */
const mustTell = async (game: Game): Promise<LiveWeeklyBattle> => {
  const at = await game.weeklyBattle();
  if (at === null) {
    throw new Error(
      "The game does not tell of the Weekly Battle. It must be started with the debug port, and have a character in play"
    );
  }
  return at;
};

/** Reads and plans; sends the game nothing. */
export const lookAtBattle = async (
  game: Game,
  { plan, onPlan }: BattleTools
): Promise<WeeklyBattlePlan> => {
  const { shown } = await planFrom(await mustTell(game), plan);
  onPlan(shown);
  return shown;
};

export const runBattle = async (
  game: Game,
  token: CancellationToken,
  tools: BattleTools
): Promise<void> => {
  // Before the way there: a battle with nothing left needs no teleport.
  const { end } = await lookAtBattle(game, tools);
  if (end === null) {
    logger.log("weekly battle - no more trophies to win today");
    return;
  }
  await openWeeklyBattle(game, token);
  await playByData(
    { game, wait: (ms) => delay(ms, token), now: Date.now },
    tools
  );
};
