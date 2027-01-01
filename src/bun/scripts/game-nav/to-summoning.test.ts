import { describe, expect, test } from "bun:test";
import { goTo } from "./location/go-to";
import { createTownSim, type TownSimOptions } from "./testing/town-sim";

const MUSHROOMS = 1;
const TOWN = 250;
/** Where the table and the rope are with the camera at 200. */
const NEAR = 200;
const TABLE_CLICK = "click 319,332";
const ROPE_CLICK = "click 409,499";

const go = async (options: TownSimOptions, mayUse?: number) => {
  const sim = createTownSim({ arrivesAt: NEAR, ...options });
  const end = await goTo(
    sim.deps,
    "summoning",
    mayUse === undefined ? {} : { mayUse }
  );
  return { ...sim, end };
};

describe("the way to Summoning", () => {
  test("from the Green Mushrooms: teleport, then the table", async () => {
    const { end, state, input, log } = await go({ map: MUSHROOMS });
    expect(end).toBe("there");
    expect(state).toMatchObject({
      map: TOWN,
      screen: { name: "summoning" },
      left: 9,
    });
    expect(input.at(-1)).toBe(TABLE_CLICK);
    expect(log).toContain("the teleport used 1, 9 left");
  });

  test("already open: nothing is sent", async () => {
    const { end, input } = await go({
      map: TOWN,
      screen: { name: "summoning" },
    });
    expect(end).toBe("there");
    expect(input).toEqual([]);
  });

  test("in the town: one click", async () => {
    const { end, input } = await go({ map: TOWN, cameraX: NEAR });
    expect(end).toBe("there");
    expect(input).toEqual([TABLE_CLICK]);
  });

  test("from Farming, on its platform: close it, go down the rope", async () => {
    const { end, input } = await go({
      map: TOWN,
      cameraX: NEAR,
      isUp: true,
      screen: { name: "farming" },
    });
    expect(end).toBe("there");
    expect(input).toEqual(["key escape", ROPE_CLICK, TABLE_CLICK]);
  });

  test("walks to the rope first when it is out of the window", async () => {
    const { end, input } = await go({ map: TOWN, cameraX: 900, isUp: true });
    expect(end).toBe("there");
    expect(input[0]).toBe("key left");
    expect(input.filter((one) => one.startsWith("click"))).toHaveLength(2);
  });

  test.each([768, 1952])(
    "walks left from camera %d until the table is in view",
    async (cameraX) => {
      const { end, input } = await go({ map: TOWN, cameraX });
      expect(end).toBe("there");
      expect(new Set(input.slice(0, -1))).toEqual(new Set(["key left"]));
      expect(input.at(-1)).toMatch(/^click .*,332$/);
    }
  );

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

  test("a lost click on the rope is sent again", async () => {
    const { end, input } = await go({
      map: TOWN,
      cameraX: NEAR,
      isUp: true,
      loses: { click: 1 },
    });
    expect(end).toBe("there");
    expect(input).toEqual([ROPE_CLICK, ROPE_CLICK, TABLE_CLICK]);
  });

  test("three lost clicks are the most", async () => {
    const { end, input } = await go({
      map: TOWN,
      cameraX: NEAR,
      loses: { click: 99 },
    });
    expect(end).toBe("failed");
    expect(input).toHaveLength(3);
  });

  test("the figures may stand right over the table", async () => {
    const { end, input } = await go({
      map: TOWN,
      cameraX: NEAR,
      tableOff: { x: 51, y: 6 },
    });
    expect(end).toBe("there");
    expect(input).toEqual([TABLE_CLICK]);
  });

  test("no click when the table is seen elsewhere", async () => {
    const { end, input, log } = await go({
      map: TOWN,
      cameraX: NEAR,
      tableOff: { x: 200, y: 0 },
    });
    expect(end).toBe("failed");
    expect(input).toEqual([]);
    expect(log.join()).toContain("seen elsewhere");
  });

  test("stays when none may be used, or the relic would kill", async () => {
    expect((await go({ map: MUSHROOMS }, 0)).input).toEqual([]);
    const deadly = await go({ map: MUSHROOMS, teleport: { isDeadly: true } });
    expect(deadly.end).toBe("barred");
    expect(deadly.input).toEqual([]);
  });

  test("without the debug port it answers at once and sends nothing", async () => {
    const { end, input } = await go({ map: MUSHROOMS, says: false });
    expect(end).toBe("cannot tell");
    expect(input).toEqual([]);
  });
});
