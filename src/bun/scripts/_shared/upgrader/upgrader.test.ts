import { describe, expect, test } from "bun:test";
import type { HsvMatcher } from "../../../game/game";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { createFakeGame } from "../testing/fake-game";
import { attackSkillOpener, inactiveTabOpener } from "./openers";
import { runUpgraderLoop, type UpgraderConfig } from "./upgrader-loop";

const matcher: HsvMatcher = {
  kind: "hsv",
  lower: { h: 0, s: 0, v: 128 },
  upper: { h: 192, s: 255, v: 255 },
};

const config = (ensureOpen: UpgraderConfig["ensureOpen"]): UpgraderConfig => ({
  ensureOpen,
  totalRows: 63,
  geometry: { scrollbarX: 700 },
  upgradeNameOf: (index) => `upgrade ${index}`,
  logPrefix: "test",
});

describe("attackSkillOpener", () => {
  test("picks the skill, then waits for the panel header with the UI matcher", async () => {
    const fake = createFakeGame(() => [{ x: 1, y: 1 }]);

    const opened = await attackSkillOpener(
      "class/skill",
      "class/header",
      "Skill",
      "test",
      "grimoire"
    )(fake.game);

    expect(opened).toBe(true);
    expect(fake.calls.filter(({ op }) => op === "click")).toHaveLength(1);
    expect(fake.calls.at(-1)).toEqual({
      op: "waitFor",
      targets: { target: { image: "class/header", matcher } },
      options: undefined,
    });
  });
});

test("a skill that opened nothing is told by the game's own state", async () => {
  const fake = createFakeGame(() => [{ x: 1, y: 1 }]);
  const opener = attackSkillOpener("a", "b", "Skill", "test", "grimoire");
  const showing = (name: "grimoire" | "research") => ({
    ...fake.game,
    openScreen: async () => ({ name }),
  });
  expect(await opener(showing("grimoire"))).toBe(true);
  expect(await opener(showing("research"))).toBe(false);
});

describe("inactiveTabOpener", () => {
  test("clicks the inactive tab when it is showing", async () => {
    const fake = createFakeGame(() => [{ x: 9, y: 9 }]);

    const opened = await inactiveTabOpener("sushi/tab", "test")(fake.game);

    expect(opened).toBe(true);
    expect(fake.calls).toEqual([
      {
        op: "look",
        targets: { target: { image: "sushi/tab", matcher } },
        options: undefined,
      },
      { op: "click", point: { x: 9, y: 9 }, options: undefined },
    ]);
  });
});

describe("runUpgraderLoop", () => {
  test("scrolls to the row, then clicks it once per level at 1.25x speed", async () => {
    const fake = createFakeGame();

    await runUpgraderLoop(
      [{ index: 10, levels: 3 }],
      config(async () => true),
      false,
      fake.game,
      createCancellationToken()
    );

    expect(fake.calls).toEqual([
      { op: "click", point: { x: 700, y: 156 }, options: undefined },
      {
        op: "click",
        point: { x: 640, y: 105 },
        options: { interval: 64, holdTime: 64, times: 3 },
      },
    ]);
  });

  test("a dry run takes a colour-filtered Frame instead of clicking the row", async () => {
    const fake = createFakeGame();

    await runUpgraderLoop(
      [{ index: 0, levels: 1 }],
      config(async () => true),
      true,
      fake.game,
      createCancellationToken()
    );

    // The list may be where the player left it: it is always put in place first.
    expect(fake.calls).toEqual([
      { op: "click", point: { x: 700, y: 90 }, options: undefined },
      { op: "snapshot", args: [{ matcher }] },
    ]);
  });

  test("stops before any input when the panel will not open", async () => {
    const fake = createFakeGame();

    const run = runUpgraderLoop(
      [{ index: 0, levels: 1 }],
      config(async () => false),
      false,
      fake.game,
      createCancellationToken()
    );
    await expect(run).rejects.toThrow("the panel did not open");

    expect(fake.calls).toEqual([]);
  });
});
