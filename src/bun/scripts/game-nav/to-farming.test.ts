import { describe, expect, test } from "bun:test";
import { goTo } from "./location/go-to";
import { createTownSim, type TownSimOptions } from "./testing/town-sim";

const MUSHROOMS = 1;
const TOWN = 250;
/** Where the farm is with the camera at 200. */
const NEAR = 200;
const FARM_CLICK = "click 337,113";

const go = async (options: TownSimOptions, mayUse?: number) => {
  const sim = createTownSim({ arrivesAt: NEAR, ...options });
  const end = await goTo(
    sim.deps,
    "farming",
    mayUse === undefined ? {} : { mayUse }
  );
  return { ...sim, end };
};
const clicksOnFarm = (input: string[]) =>
  input.filter((one) => one.startsWith("click") && one.endsWith(",113"));

describe("the way to Farming", () => {
  test("from the Green Mushrooms: teleport, then the farm", async () => {
    const { end, state, input, log } = await go({ map: MUSHROOMS });
    expect(end).toBe("there");
    expect(state).toMatchObject({
      map: TOWN,
      screen: { name: "farming" },
      left: 9,
    });
    expect(clicksOnFarm(input)).toEqual([FARM_CLICK]);
    expect(log).toContain("the teleport used 1, 9 left");
  });

  test("already open: nothing is sent", async () => {
    const { end, input } = await go({ map: TOWN, screen: { name: "farming" } });
    expect(end).toBe("there");
    expect(input).toEqual([]);
  });

  test("in the town: one click, however long the walk", async () => {
    const { end, input } = await go({
      map: TOWN,
      cameraX: NEAR,
      walksMs: 15_000,
    });
    expect(end).toBe("there");
    expect(input).toEqual([FARM_CLICK]);
  });

  test.each([768, 1952])(
    "walks left from camera %d until the farm is in view",
    async (cameraX) => {
      const { end, input } = await go({ map: TOWN, cameraX });
      expect(end).toBe("there");
      expect(new Set(input.slice(0, -1))).toEqual(new Set(["key left"]));
      expect(clicksOnFarm(input)).toHaveLength(1);
    }
  );

  test("closes another screen first", async () => {
    const { end, input } = await go({
      map: TOWN,
      cameraX: NEAR,
      screen: { name: "construction", tab: "cogs" },
    });
    expect(end).toBe("there");
    expect(input).toEqual(["close panels", FARM_CLICK]);
  });

  test.each([
    ["the first click", { click: 1 }],
    ["two clicks", { click: 2 }],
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

  test("a lost click is sent again, and three are the most", async () => {
    const once = await go({ map: TOWN, cameraX: NEAR, loses: { click: 1 } });
    expect(once.end).toBe("there");
    expect(once.input).toEqual([FARM_CLICK, FARM_CLICK]);
    const never = await go({ map: TOWN, cameraX: NEAR, loses: { click: 99 } });
    expect(never.end).toBe("failed");
    expect(never.input).toHaveLength(3);
  });

  test("clicks though the character hides the farm", async () => {
    const { end } = await go({ map: TOWN, cameraX: NEAR, farmOff: null });
    expect(end).toBe("there");
  });

  test("no click when the farm is seen elsewhere", async () => {
    const { end, input, log } = await go({
      map: TOWN,
      cameraX: NEAR,
      farmOff: { x: 200, y: 0 },
    });
    expect(end).toBe("failed");
    expect(input).toEqual([]);
    expect(log.join()).toContain("seen elsewhere");
  });

  test("no click when Farming opened while the image was looked for", async () => {
    const sim = createTownSim({ map: TOWN, cameraX: NEAR });
    const { look } = sim.deps.game;
    sim.deps.game.look = (async (target: never, more: never) => {
      const seen = await look(target, more);
      sim.state.screen = { name: "farming" };
      return seen;
    }) as typeof look;
    expect(await goTo(sim.deps, "farming")).toBe("there");
    expect(sim.input).toEqual([]);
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

  test("without the debug port it answers at once and sends nothing", async () => {
    const { end, input, clock } = await go({ map: MUSHROOMS, says: false });
    expect(end).toBe("cannot tell");
    expect(input).toEqual([]);
    expect(clock()).toBe(0);
  });
});
