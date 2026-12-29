// The way to the Brewing tab, when the game tells of its Alchemy.

import { describe, expect, test } from "bun:test";
import type { LiveAlchemy, Target } from "../../game/game";
import { createFakeGame } from "../_shared/testing/fake-game";
import { alchemy } from "./alchemy";

const PATH = "ui/map/world-2/alchemy";

const run = async (options: {
  tab: LiveAlchemy["tab"];
  tabSeenAt?: { x: number; y: number };
}) => {
  const { tab, tabSeenAt = { x: 44, y: 63 } } = options;
  const fake = createFakeGame(({ image }: Target) => {
    if (image === `${PATH}/exit`) {
      return [{ x: 738, y: 63 }];
    }
    return image === `${PATH}/brewing_off` ? [tabSeenAt] : [];
  });
  const clicked = () => fake.calls.some(({ op }) => op === "click");
  const game = {
    ...fake.game,
    alchemy: async (): Promise<LiveAlchemy> => ({
      isOpen: true,
      tab: clicked() ? "brewing" : tab,
      brewingAt: { x: 43, y: 65 },
      cauldrons: [],
      hasPanel: false,
      chosen: null,
    }),
  };
  const isThere = await alchemy.toBrewing(game);
  return {
    isThere,
    clicks: fake.calls.flatMap((c) => (c.op === "click" ? [c.point] : [])),
  };
};

describe("the way to the Brewing tab", () => {
  test("clicks nothing when it is open", async () => {
    expect(await run({ tab: "brewing" })).toEqual({
      isThere: true,
      clicks: [],
    });
  });

  test("clicks the tab once from another one", async () => {
    expect(await run({ tab: "vials" })).toEqual({
      isThere: true,
      clicks: [{ x: 43, y: 65 }],
    });
  });

  test("clicks nothing when the tab is seen elsewhere", async () => {
    expect(await run({ tab: "vials", tabSeenAt: { x: 200, y: 63 } })).toEqual({
      isThere: false,
      clicks: [],
    });
  });
});
