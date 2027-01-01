import { describe, expect, test } from "bun:test";
import type { LiveWhereabouts } from "../../game/game";
import { goTo } from "./location/go-to";
import { createTownSim, type TownSimOptions } from "./testing/town-sim";
import { teleportsFor } from "./town-moves";

/** Spore Meadows, the Green Mushrooms' map in World 1. */
const MUSHROOMS = 1;
const TOWN = 300;

const go = async (options: TownSimOptions, mayUse?: number) => {
  const sim = createTownSim(options);
  const end = await goTo(
    sim.deps,
    "sushi station",
    mayUse === undefined ? {} : { mayUse }
  );
  return { ...sim, end };
};
/** The game takes a mouse move only after a click, so one is sent beside. */
const HARMLESS_CLICK = "click 280,540";
const OPENS = [HARMLESS_CLICK, "hover 527,93", "click 527,93"];
const isRealClick = (one: string) =>
  one.startsWith("click") && one !== HARMLESS_CLICK;
const isTeleport = (one: string) => one === "click 316,464";

describe("the way to the Sushi Station", () => {
  test("from the Green Mushrooms: teleport, then the button", async () => {
    const { end, state, input, log } = await go({ map: MUSHROOMS });
    expect(end).toBe("there");
    expect(state).toMatchObject({
      map: TOWN,
      screen: { name: "sushi station" },
      left: 9,
    });
    expect(input.filter(isTeleport)).toHaveLength(1);
    expect(input.slice(-3)).toEqual(OPENS);
    expect(log).toContain("the teleport used 1, 9 left");
  });

  test("already there: nothing is sent", async () => {
    const { end, input } = await go({
      map: TOWN,
      screen: { name: "sushi station" },
    });
    expect(end).toBe("there");
    expect(input).toEqual([]);
  });

  test("in the town, no teleport", async () => {
    const { end, input } = await go({ map: TOWN });
    expect(end).toBe("there");
    expect(input).toEqual(OPENS);
  });

  test.each([
    ["the right end", 1952, "key left"],
    ["the left end", 0, "key right"],
  ])(
    "walks from %s of the town until the button is in view",
    async (_, cameraX, key) => {
      const { end, input } = await go({ map: MUSHROOMS, arrivesAt: cameraX });
      expect(end).toBe("there");
      const keys = input.filter((one) => one.startsWith("key"));
      expect(new Set(keys)).toEqual(new Set([key]));
    }
  );

  test.each([
    ["Construction", { name: "construction", tab: "cogs" }, "click 732,67"],
    ["the Codex", { name: "codex", isQuickRef: true }, "click 714,539"],
    ["a screen that is not known", null, "key escape"],
  ] as const)("closes %s first", async (_, screen, close) => {
    const { end, input } = await go({ map: TOWN, screen });
    expect(end).toBe("there");
    expect(input[0]).toBe(close);
  });

  test.each([
    ["the first click", { click: 1 }],
    ["two clicks", { click: 2 }],
    ["a hover", { hover: 1 }],
    ["the teleport", { teleport: 1 }],
    ["a key", { key: 1 }],
  ])("gets there though the game loses %s", async (_, loses) => {
    const { end, state } = await go({
      map: MUSHROOMS,
      arrivesAt: 1952,
      loses,
    });
    expect(end).toBe("there");
    expect(state.left).toBe(9);
  });

  test("from another screen while the game drops keys: CODEX, twice", async () => {
    const { end, input } = await go({
      map: TOWN,
      screen: { name: "research" },
      takesKeys: false,
    });
    expect(end).toBe("there");
    expect(input).toEqual(["click 714,537", "click 714,539", ...OPENS]);
  });

  test("an open Codex is closed by its button while the game drops keys", async () => {
    const { end, input } = await go({
      map: TOWN,
      screen: { name: "codex", isQuickRef: false },
      takesKeys: false,
    });
    expect(end).toBe("there");
    expect(input[0]).toBe("click 714,539");
    expect(input).not.toContain("key escape");
  });

  test("walks only once the game takes keys", async () => {
    const { end, input } = await go({
      map: TOWN,
      cameraX: 1952,
      takesKeys: false,
    });
    expect(end).toBe("there");
    expect(input.slice(0, 3)).toEqual([
      "click 714,537",
      "click 714,539",
      "key left",
    ]);
  });

  test("no click for the keys where none are needed", async () => {
    const { input } = await go({ map: TOWN, takesKeys: false });
    expect(input).toEqual(OPENS);
  });

  test("waits for a map that loads slowly", async () => {
    expect((await go({ map: MUSHROOMS, loadsMs: 9000 })).end).toBe("there");
  });

  test("a button that never opens to the mouse is not clicked", async () => {
    const { end, input } = await go({ map: TOWN, loses: { hover: 99 } });
    expect(end).toBe("failed");
    expect(input.filter(isRealClick)).toEqual([]);
  });

  test.each([
    ["is not seen", null],
    ["is seen elsewhere", { x: 200, y: 0 }],
  ])("no click when the button's label %s", async (_, labelOff) => {
    const { end, input, log } = await go({ map: TOWN, labelOff });
    expect(end).toBe("failed");
    expect(input.filter(isRealClick)).toEqual([]);
    expect(log.join()).toContain("its label is not seen there");
  });

  test("a locked station is not clicked, nor tried by the images", async () => {
    const { end, input, log } = await go({ map: TOWN, isUnlocked: false });
    expect(end).toBe("barred");
    expect(input.filter(isRealClick)).toEqual([]);
    expect(log).toContain("the Sushi Station is not unlocked");
  });

  test("never teleports with the relic that kills", async () => {
    const { end, input, log } = await go({
      map: MUSHROOMS,
      teleport: { isDeadly: true, companion: 1 },
    });
    expect(end).toBe("barred");
    expect(input).toEqual([]);
    expect(log.join()).toContain("relic");
  });

  test("stays when no teleport is left, or none may be used", async () => {
    const none = await go({ map: MUSHROOMS, teleport: { left: 0 } });
    expect(none.end).toBe("barred");
    expect(none.input).toEqual([]);
    const kept = await go({ map: MUSHROOMS }, 0);
    expect(kept.end).toBe("barred");
    expect(kept.state.left).toBe(10);
  });

  test("a state lost in the teleport is not called a free one", async () => {
    const sim = createTownSim({ map: MUSHROOMS });
    const { whereabouts } = sim.deps.game;
    sim.deps.game.whereabouts = async () =>
      sim.state.map === MUSHROOMS ? whereabouts() : null;
    expect(await goTo(sim.deps, "sushi station")).toBe("cannot tell");
    expect(sim.log).toContain("cannot tell where the teleport led");
    expect(sim.log.join()).not.toContain("free");
  });

  test("a free teleport needs none left and none allowed", async () => {
    const { end, state } = await go(
      { map: MUSHROOMS, teleport: { left: 0, companion: 1 } },
      0
    );
    expect(end).toBe("there");
    expect(state.left).toBe(0);
  });

  test("without the debug port it answers at once and sends nothing", async () => {
    const { end, input, clock } = await go({ map: MUSHROOMS, says: false });
    expect(end).toBe("cannot tell");
    expect(input).toEqual([]);
    expect(clock()).toBe(0);
  });
});

describe("what a teleport takes", () => {
  const takes = (
    from: number,
    to: number,
    more: Partial<LiveWhereabouts["teleport"]> = {}
  ) =>
    teleportsFor(
      {
        map: from,
        teleport: {
          left: 5,
          companion: 0,
          townsFree: false,
          freeMaps: [],
          isDeadly: false,
          ...more,
        },
      },
      to
    );

  test("one, unless the game makes it free", () => {
    expect(takes(1, 300)).toBe(1);
    expect(takes(1, 300, { companion: 1 })).toBe(0);
    expect(takes(1, 27, { freeMaps: [27], left: 0 })).toBe(0);
  });

  test("none from town to town, only when that is unlocked", () => {
    expect(takes(0, 300, { townsFree: true, left: 0 })).toBe(0);
    expect(takes(1, 300, { townsFree: true })).toBe(1);
    expect(takes(0, 300)).toBe(1);
  });

  test("the companion that keeps them needs one all the same", () => {
    expect(takes(1, 300, { companion: 1.5 })).toBe(0);
    expect(takes(1, 300, { companion: 1.5, left: 0 })).toBeNull();
  });
});
