import { expect, test } from "bun:test";
import type { LiveSummoning } from "../../../game/game";
import { goInside } from "../../_shared/route/inside";
import { NO_MATCH } from "../../game-nav/testing/town-sim";
import { insideSummoning } from "./inside";

const closeIn = async (phase: LiveSummoning["phase"]) => {
  let t = 0;
  let at: LiveSummoning = { ...NO_MATCH, screen: "board", phase };
  let clicks = 0;
  const { answer } = await goInside(
    {
      game: { click: async () => {} },
      wait: async (ms) => {
        t += ms;
      },
      now: () => t,
    },
    insideSummoning(async () => at, {
      clickEndless: async () => {},
      clickClose: async () => {
        clicks++;
        at = { ...at, screen: "opponents" };
      },
    }),
    { screen: ["closed", "opponents"] }
  );
  return { answer, clicks };
};

test("a board with no match on it is closed", async () => {
  expect(await closeIn("ready")).toEqual({ answer: "there", clicks: 1 });
});

test.each(["fight", "won", "chest", "opening"] as const)(
  "a board with a match on it, %s: not clicked, as that gives it up",
  async (phase) => {
    expect(await closeIn(phase)).toEqual({ answer: "no way", clicks: 0 });
  }
);
