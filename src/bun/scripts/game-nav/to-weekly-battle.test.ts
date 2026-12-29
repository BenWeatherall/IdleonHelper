import { describe, expect, test } from "bun:test";
import { createTownSim, type TownSimOptions } from "./testing/town-sim";
import { goToWeeklyBattle } from "./to-weekly-battle";

const MUSHROOMS = 1;
const TOWN = 50;
const BOSS_CLICK = "click 412,248";

const go = async (options: TownSimOptions, mayUse?: number) => {
  const sim = createTownSim(options);
  const end = await goToWeeklyBattle(
    sim.deps,
    mayUse === undefined ? {} : { mayUse }
  );
  return { ...sim, end };
};

describe("the way to the Weekly Battle", () => {
  test("from the Green Mushrooms: teleport, then the boss", async () => {
    const { end, state, input } = await go({ map: MUSHROOMS });
    expect(end).toBe("there");
    expect(state).toMatchObject({
      map: TOWN,
      screen: { name: "weekly battle" },
      left: 9,
    });
    expect(input.at(-1)).toBe(BOSS_CLICK);
  });

  test("already open: nothing is sent", async () => {
    const { end, input } = await go({
      map: TOWN,
      screen: { name: "weekly battle" },
    });
    expect(end).toBe("there");
    expect(input).toEqual([]);
  });

  test("closes what is open first", async () => {
    const { end, input } = await go({ map: TOWN, screen: { name: "items" } });
    expect(end).toBe("there");
    expect(input).toEqual(["close panels", BOSS_CLICK]);
  });

  test.each([0, 1952])("walks from camera %d to it", async (cameraX) => {
    const { end, input } = await go({ map: TOWN, cameraX });
    expect(end).toBe("there");
    expect(new Set(input.slice(0, -1))).toEqual(
      new Set([cameraX === 0 ? "key right" : "key left"])
    );
  });

  test("a lost click is sent again, three times at most", async () => {
    const one = await go({ map: TOWN, loses: { click: 1 } });
    expect(one.end).toBe("there");
    expect(one.input).toEqual([BOSS_CLICK, BOSS_CLICK]);
    const all = await go({ map: TOWN, loses: { click: 99 } });
    expect(all.end).toBe("failed");
    expect(all.input).toHaveLength(3);
  });

  test("stays when no teleport may be used, or the relic would kill", async () => {
    expect((await go({ map: MUSHROOMS }, 0)).input).toEqual([]);
    const deadly = await go({ map: MUSHROOMS, teleport: { isDeadly: true } });
    expect(deadly.end).toBe("barred");
    expect(deadly.input).toEqual([]);
  });

  test("without the debug port it sends nothing", async () => {
    const { end, input } = await go({ map: TOWN, says: false });
    expect(end).toBe("cannot tell");
    expect(input).toEqual([]);
  });
});
