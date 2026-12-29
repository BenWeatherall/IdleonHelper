// The Weekly Battle's planning thread (ADR 0014): the search for the best
// picks, asked by `planning-thread.ts` so the Bun main thread stays free to
// hear Stop.
import { errorMessage } from "@/shared/error-message";
import { type BattlePlan, planBattle } from "@/shared/weekly-battle/planner";
import type {
  PlanningMessage,
  PlanningReply,
} from "../scripts/_shared/planning-thread";
import type { BattleRequest } from "../scripts/world2/weekly-battle/planning-thread";

// Bun's worker global scope; bun-types does not declare it.
declare var self: Worker;

if (Bun.isMainThread) {
  throw new Error("weekly-battle-planning.worker must be spawned as a Worker");
}

self.addEventListener(
  "message",
  ({ data: { id, request } }: MessageEvent<PlanningMessage<BattleRequest>>) => {
    let reply: PlanningReply<BattlePlan>;
    try {
      reply = { id, answer: planBattle(request.setup, request.state) };
    } catch (error) {
      reply = { id, error: errorMessage(error) };
    }
    self.postMessage(reply);
  }
);
