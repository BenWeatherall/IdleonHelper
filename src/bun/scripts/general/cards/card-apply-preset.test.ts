import { describe, expect, mock, test } from "bun:test";
import type { CardGoalId } from "../../../../shared/cards/pick-cards";
import type { RawJson } from "../../../../types/raw-json";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { noExit } from "../../define-script";

mock.module("electrobun/bun", () => ({
  BuildConfig: {},
  PATHS: { RESOURCES_FOLDER: "resources" },
  Utils: { paths: { userData: "user-data" } },
}));
const { default: applyPreset } = await import("./card-apply-preset");

/** Slot 6 has no fixed cards; nothing may be clicked before there are some. */
const applyTo6 = (goal: CardGoalId | null, counts?: string) => {
  const { game, calls } = createFakeGame();
  const run = applyPreset.run({
    token: createCancellationToken(),
    game,
    save: {
      latest: () =>
        counts === undefined
          ? null
          : {
              save: { data: { Cards0: counts } } as unknown as RawJson,
              lastUpdated: 1,
              receivedAt: 1,
              fromCache: false,
            },
      waitForNewer: async () => null,
    },
    args: [6, goal],
    onExit: noExit,
  });
  return { run, calls };
};

describe("Apply Preset without cards to equip", () => {
  test("a preset without cards and goal is refused before any input", async () => {
    const { run, calls } = applyTo6(null);
    await expect(run).rejects.toThrow("No cards defined for preset slot 6");
    expect(calls).toEqual([]);
  });

  test("a goal without a Save falls back to the fixed cards", async () => {
    const { run } = applyTo6("drop-rate");
    await expect(run).rejects.toThrow("No cards defined for preset slot 6");
  });

  test("a goal no owned card gives leaves the preset alone", async () => {
    const { run, calls } = applyTo6("drop-rate", '{"mushG":10}');
    await expect(run).rejects.toThrow("No card you own gives drop rate");
    expect(calls).toEqual([]);
  });
});
