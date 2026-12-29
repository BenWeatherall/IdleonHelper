// The Weekly Battle's planning, off the Bun main thread (ADR 0014): a new
// battle takes some 200 ms. Without the worker it runs on the thread.

import { type BattlePlan, planBattle } from "@/shared/weekly-battle/planner";
import type { BattleSetup, BattleState } from "@/shared/weekly-battle/rules";
import {
  createPlanningThread,
  type PlanningThread,
} from "../../_shared/planning-thread";

/** The bundled worker's file name under the app's workers folder (scripts/build-worker.ts). */
export const PLANNING_WORKER_FILE = "weekly-battle-planning.worker.js";

export type BattleRequest = { setup: BattleSetup; state: BattleState };

export const createBattlePlanning = (options: {
  readonly workerPath: string | URL;
  readonly log: (level: "warn", msg: string) => void;
}): PlanningThread<BattleRequest, BattlePlan> =>
  createPlanningThread<BattleRequest, BattlePlan>({
    ...options,
    answerInPlace: ({ setup, state }) => planBattle(setup, state),
  });
