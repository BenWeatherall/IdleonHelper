import { expect, test } from "bun:test";
import { planBattle } from "@/shared/weekly-battle/planner";
import {
  LIVE_SETUP,
  LIVE_STATE,
} from "@/shared/weekly-battle/testing/live-battle";
import type { WeeklyBattlePlan } from "@/types/scripts";
import type { LiveWeeklyBattle } from "../../../game/game";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { lookAtBattle, runBattle } from "./run-battle";

const toolsInto = (plans: WeeklyBattlePlan[]) => ({
  plan: async (...asked: Parameters<typeof planBattle>) => planBattle(...asked),
  onPlan: (plan: WeeklyBattlePlan) => {
    plans.push(plan);
  },
});
/** A game that tells of a battle and takes no other question. */
const gameWith = (battle: Partial<LiveWeeklyBattle>) => {
  const fake = createFakeGame(() => []);
  return {
    ops: fake.ops,
    game: {
      ...fake.game,
      weeklyBattle: async () =>
        ({
          boss: "Some Boss",
          characters: 11,
          turn: 3,
          isOver: false,
          reset: { isUsed: false, at: { x: 0, y: 0 } },
          beaten: 2,
          trophies: 53,
          rules: { setup: LIVE_SETUP, state: LIVE_STATE },
          ...battle,
        }) as LiveWeeklyBattle,
    },
  };
};

test("looks at the battle and sends nothing", async () => {
  const { game, ops } = gameWith({});
  const plans: WeeklyBattlePlan[] = [];
  await lookAtBattle(game, toolsInto(plans));
  expect(ops()).toEqual([]);
  expect(plans).toHaveLength(1);
  expect(plans[0]).toMatchObject({
    boss: "Some Boss",
    character: 4,
    end: { beaten: 5, trophies: 82 },
  });
  expect(plans[0]?.picks).toHaveLength(8);
});

test("with nothing left to win it does not even go there", async () => {
  const { game, ops } = gameWith({
    turn: 11,
    isOver: true,
    reset: { isUsed: true, at: { x: 0, y: 0 } },
  });
  await runBattle(game, createCancellationToken(), toolsInto([]));
  expect(ops()).toEqual([]);
});

test("a game that does not tell of the battle gets no input", async () => {
  const fake = createFakeGame(() => [{ x: 1, y: 1 }]);
  const token = createCancellationToken();
  await expect(runBattle(fake.game, token, toolsInto([]))).rejects.toThrow(
    "does not tell of the Weekly Battle"
  );
  expect(fake.ops()).toEqual(["weeklyBattle"]);
});
