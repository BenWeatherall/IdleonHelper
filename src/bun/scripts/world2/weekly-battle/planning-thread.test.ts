// The planning off the Bun main thread (ADR 0014), checked without a clock
// (ADR 0043): a spy counts what the main thread plans.

import { afterAll, expect, spyOn, test } from "bun:test";
import * as planner from "@/shared/weekly-battle/planner";
import {
  LIVE_SETUP,
  LIVE_STATE,
} from "@/shared/weekly-battle/testing/live-battle";
import {
  createCancellationToken,
  OperationCancelledError,
} from "../../../utils/cancellation-token";
import { createBattlePlanning } from "./planning-thread";

const request = { setup: LIVE_SETUP, state: LIVE_STATE };
const lines: string[] = [];
const log = (_: "warn", msg: string) => lines.push(msg);
const planning = createBattlePlanning({
  workerPath: new URL(
    "../../../workers/weekly-battle-planning.worker.ts",
    import.meta.url
  ),
  log,
});
afterAll(() => planning.dispose());

test("answers as planning in place, and the thread plans nothing", async () => {
  const here = planner.planBattle(LIVE_SETUP, LIVE_STATE);
  const spy = spyOn(planner, "planBattle");
  expect(await planning.answer(request, createCancellationToken())).toEqual(
    here
  );
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
  expect(lines).toEqual([]);
});

test("a stop ends the wait", async () => {
  const token = createCancellationToken();
  const asked = planning.answer(request, token);
  token.cancel();
  await expect(asked).rejects.toThrow(OperationCancelledError);
});

test("without the worker it plans on the thread, and says so", async () => {
  const without = createBattlePlanning({ workerPath: "/none.js", log });
  const { end } = await without.answer(request, createCancellationToken());
  expect(end.beaten).toBe(5);
  expect(lines.join()).toContain("Bun main thread");
  without.dispose();
});
