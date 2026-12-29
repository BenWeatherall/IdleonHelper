// The planning off the Bun main thread (ADR 0014), timed: `bun run test:perf`
// runs it, not the gate (ADR 0043).

import { expect, test } from "bun:test";
import {
  LIVE_SETUP,
  NEW_BATTLE,
} from "@/shared/weekly-battle/testing/live-battle";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { createBattlePlanning } from "./planning-thread";

/** ADR 0014: the most the Bun main thread computes in one go. */
const BUDGET_MS = 50;

test("a whole battle is planned, and the thread is never held longer than the budget", async () => {
  const planning = createBattlePlanning({
    workerPath: new URL(
      "../../../workers/weekly-battle-planning.worker.ts",
      import.meta.url
    ),
    log: () => {},
  });
  const ask = () =>
    planning.answer(
      { setup: LIVE_SETUP, state: NEW_BATTLE },
      createCancellationToken()
    );
  await ask(); // warm
  let last = performance.now();
  let longest = 0;
  const tick = setInterval(() => {
    longest = Math.max(longest, performance.now() - last);
    last = performance.now();
  }, 5);
  await ask();
  longest = Math.max(longest, performance.now() - last);
  clearInterval(tick);
  planning.dispose();
  expect(longest).toBeLessThan(BUDGET_MS);
});
