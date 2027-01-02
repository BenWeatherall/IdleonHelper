// The ways by a thing on a map, and by the menu in the World 7 town. That each
// is reached from everywhere is tested in go-to.test.ts.

import { describe, expect, test } from "bun:test";
import { createTownSim, type TownSimOptions } from "../testing/town-sim";
import { goTo } from "./go-to";
import type { Destination } from "./graph";

const TOWN_3 = 100;
const CASTLE = 264;
const TOWN_7 = 300;

const go = async (options: TownSimOptions, to: Destination) => {
  const sim = createTownSim(options);
  return { ...sim, end: await goTo(sim.deps, to) };
};

describe("the trap drone", () => {
  test("in the window: one click, and the walk is waited for", async () => {
    const { end, input } = await go(
      { map: TOWN_3, walksMs: 9000 },
      "trap drone"
    );
    expect(end).toBe("there");
    expect(input).toEqual(["click 284,83"]);
  });

  test("from a lower floor: up the rope first", async () => {
    const { end, input } = await go({ map: TOWN_3, isLow: true }, "trap drone");
    expect(end).toBe("there");
    expect(input).toEqual(["click 345,90", "click 284,83"]);
  });

  test("out to a side: walks, and only then climbs", async () => {
    const { end, input } = await go(
      { map: TOWN_3, isLow: true, cameraX: 0 },
      "trap drone"
    );
    expect(end).toBe("there");
    expect(input[0]).toBe("key right");
    expect(input.filter((one) => one.startsWith("click"))).toHaveLength(2);
  });

  test("a lost click is sent again", async () => {
    const { end, input } = await go(
      { map: TOWN_3, isLow: true, loses: { click: 1 } },
      "trap drone"
    );
    expect(end).toBe("there");
    expect(input).toHaveLength(3);
  });

  test("not built: no click, and the log says why", async () => {
    const { end, input, log } = await go(
      { map: TOWN_3, isDroneBuilt: false },
      "trap drone"
    );
    expect(end).toBe("barred");
    expect(input).toEqual([]);
    expect(log).toContain("the Trapper Drone is not built");
  });
});

describe("the Emperor's banner", () => {
  test("AUTO goes off before the walk to it", async () => {
    const { end, input } = await go({ map: CASTLE, cameraX: 426 }, "emperor");
    expect(end).toBe("there");
    expect(input).toEqual(["click 443,539", "click 219,239"]);
  });

  test("seen elsewhere than the game has it: no click", async () => {
    const { end, input } = await go(
      { map: CASTLE, cameraX: 426, auto: "off", bannerOff: 200 },
      "emperor"
    );
    expect(end).toBe("failed");
    expect(input).toEqual([]);
  });
});

describe("Minehead", () => {
  test("its own button, not the Sushi Station's beside it", async () => {
    const { end, state } = await go({ map: TOWN_7 }, "minehead");
    expect(end).toBe("there");
    expect(state.screen).toEqual({ name: "minehead" });
  });

  test("with no Sushi Station there is no label to look for", async () => {
    const { end } = await go(
      { map: TOWN_7, isUnlocked: false, labelOff: null },
      "minehead"
    );
    expect(end).toBe("there");
  });

  test("locked: not clicked", async () => {
    const { end, log } = await go(
      { map: TOWN_7, isMineheadUnlocked: false },
      "minehead"
    );
    expect(end).toBe("barred");
    expect(log).toContain("Minehead is not unlocked");
  });

  test("covered: not clicked", async () => {
    const { end, state } = await go(
      { map: TOWN_7, labelOff: null },
      "minehead"
    );
    expect(end).toBe("failed");
    expect(state.screen).toEqual({ name: "none" });
  });
});
