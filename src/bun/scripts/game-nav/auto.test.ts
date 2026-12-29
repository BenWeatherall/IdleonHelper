import { describe, expect, test } from "bun:test";
import type { HsvMatcher } from "../../game/game";
import type { LiveWhereabouts } from "../../game/game";
import { BAR, createFakeGame } from "../_shared/testing/fake-game";
import { readAuto, setAuto } from "./auto";

const matcher: HsvMatcher = {
  kind: "hsv",
  lower: { h: 0, s: 0, v: 128 },
  upper: { h: 192, s: 255, v: 255 },
};

describe("setAuto", () => {
  test("looks for both states on one Frame with the auto matcher and threshold", async () => {
    const fake = createFakeGame((t) =>
      t.image === "ui/auto/auto_off" ? [{ x: 3, y: 4 }] : []
    );

    await setAuto("off", fake.game);

    expect(fake.calls).toEqual([
      { op: "whereabouts" },
      {
        op: "look",
        targets: {
          on: { image: "ui/auto/auto_on", matcher, threshold: 0.85 },
          off: { image: "ui/auto/auto_off", matcher, threshold: 0.85 },
        },
        options: undefined,
      },
    ]);
  });

  test("toggles by clicking the state that is showing", async () => {
    const fake = createFakeGame((t) =>
      t.image === "ui/auto/auto_off" ? [{ x: 3, y: 4 }] : []
    );

    await setAuto("on", fake.game);

    expect(fake.calls[2]).toEqual({
      op: "click",
      point: { x: 3, y: 4 },
      options: undefined,
    });
  });

  test("throws when neither state is showing", async () => {
    const fake = createFakeGame();

    await expect(setAuto("on", fake.game)).rejects.toThrow(
      "auto button not visible"
    );
  });
});

describe("AUTO by the game's own state", () => {
  const at = (auto: "on" | "off") =>
    ({ auto, bar: BAR }) as unknown as LiveWhereabouts;
  const saying = (
    auto: "on" | "off",
    image: string,
    x: number = BAR.auto!.x
  ) => {
    const fake = createFakeGame((t) =>
      t.image === image ? [{ x, y: BAR.auto!.y }] : []
    );
    return {
      fake,
      game: { ...fake.game, whereabouts: async () => at(auto) },
      clicks: () => fake.calls.filter(({ op }) => op === "click").length,
    };
  };

  test("is read without the button in view", async () => {
    const { game } = saying("on", "none");
    expect(await readAuto(game)).toBe("on");
  });

  test("is set where both have the button", async () => {
    const { game, clicks } = saying("off", "ui/auto/auto_off");
    await setAuto("on", game);
    expect(clicks()).toBe(1);
  });

  test("nothing is clicked when they disagree on the state or the place", async () => {
    const state = saying("off", "ui/auto/auto_on");
    await expect(setAuto("on", state.game)).rejects.toThrow("the game has it");
    const place = saying("off", "ui/auto/auto_off", 100);
    await expect(setAuto("on", place.game)).rejects.toThrow("has its button");
    expect(state.clicks() + place.clicks()).toBe(0);
  });
});
