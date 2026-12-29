import { join } from "node:path";
import { workersDir } from "../../../paths";
import { setState } from "../../../state-hub";
import type { CancellationToken } from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { defineScript } from "../../define-script";
import { createBattlePlanning, PLANNING_WORKER_FILE } from "./planning-thread";
import { type BattleTools, lookAtBattle, runBattle } from "./run-battle";

const withPlanner = async (
  token: CancellationToken,
  use: (tools: BattleTools) => Promise<unknown>
): Promise<undefined> => {
  const planning = createBattlePlanning({
    workerPath: join(workersDir(), PLANNING_WORKER_FILE),
    log: (level, msg) => logger[level](`weekly battle - ${msg}`),
  });
  try {
    await use({
      plan: (setup, state) => planning.answer({ setup, state }, token),
      onPlan: (plan) => setState("weeklyBattle", plan),
    });
  } finally {
    planning.dispose();
  }
};

export const weeklyBattlePlan = defineScript<[]>({
  id: "world2.weeklyBattle.plan",
  name: "Weekly Battle Plan",
  run: ({ game, token }) =>
    withPlanner(token, (tools) => lookAtBattle(game, tools)),
});

export const weeklyBattleRun = defineScript<[]>({
  id: "world2.weeklyBattle.run",
  name: "Weekly Battle Run",
  run: ({ game, token }) =>
    withPlanner(token, (tools) => runBattle(game, token, tools)),
});
