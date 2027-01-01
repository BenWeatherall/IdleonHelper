import { describe, expect, test } from "bun:test";
import { goTo } from "./location/go-to";
import { createTownSim, type TownSimOptions } from "./testing/town-sim";

const FARM_TOWN = 250;
const BROODNEST = 258;
const LEDGE_CLICK = "click 150,480";

const go = async (options: TownSimOptions) => {
  const sim = createTownSim(options);
  return { ...sim, end: await goTo(sim.deps, "Legumulyte's ledge") };
};

describe("the way to Legumulyte", () => {
  test("from Farming: close it, teleport, AUTO off, his ledge", async () => {
    const { end, state, input, log } = await go({
      map: FARM_TOWN,
      screen: { name: "farming" },
    });
    expect(end).toBe("there");
    expect(state).toMatchObject({ map: BROODNEST, left: 9 });
    expect(input[0]).toBe("close panels");
    expect(input.slice(-2)).toEqual(["click 443,539", LEDGE_CLICK]);
    expect(log).toContain("the teleport used 1, 9 left");
  });

  test("a long walk takes one click", async () => {
    const { end, input } = await go({
      map: BROODNEST,
      auto: "off",
      walksMs: 20_000,
    });
    expect(end).toBe("there");
    expect(input).toEqual([LEDGE_CLICK]);
  });

  test("his ledge out of the window: nearer first, then to him", async () => {
    const { end, input } = await go({
      map: BROODNEST,
      auto: "off",
      isFar: true,
      walksMs: 5000,
    });
    expect(end).toBe("there");
    expect(input).toEqual(["click 340,436", LEDGE_CLICK]);
  });

  test("a lost click is sent again", async () => {
    const { end, input } = await go({
      map: BROODNEST,
      auto: "off",
      loses: { click: 1 },
    });
    expect(end).toBe("there");
    expect(input).toEqual([LEDGE_CLICK, LEDGE_CLICK]);
  });

  test.each([
    ["no teleport is left", { left: 0 }],
    ["the relic would kill the character", { isDeadly: true }],
  ])("nothing is sent when %s", async (_, teleport) => {
    const { end, input } = await go({ map: FARM_TOWN, teleport });
    expect(end).toBe("barred");
    expect(input).toEqual([]);
  });

  test("cannot tell without the game's own state", async () => {
    const { end } = await go({ map: FARM_TOWN, says: false });
    expect(end).toBe("cannot tell");
  });
});
