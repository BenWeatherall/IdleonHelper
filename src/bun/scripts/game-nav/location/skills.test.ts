import { describe, expect, test } from "bun:test";
import { createTownSim, type TownSimOptions } from "../testing/town-sim";
import { goTo } from "./go-to";
import type { Destination } from "./graph";

const MUSHROOMS = 1;
const ATTACKS = "click 508,539";
const PAGE_BACK = "click 937,555";

const go = async (options: Partial<TownSimOptions>, to: Destination) => {
  const sim = createTownSim({ map: MUSHROOMS, ...options });
  return { ...sim, end: await goTo(sim.deps, to) };
};

describe("a skill on the attack bar", () => {
  test("on the page in view: the attacks, then its slot", async () => {
    const { end, input } = await go({}, "trap totals");
    expect(end).toBe("there");
    expect(input).toEqual([ATTACKS, "click 644,540"]);
  });

  test("on another page: the bar is turned back to it", async () => {
    const { end, input } = await go({}, "grimoire");
    expect(end).toBe("there");
    expect(input).toEqual([ATTACKS, PAGE_BACK, PAGE_BACK, "click 644,540"]);
  });

  test("with the attacks open they are not opened again", async () => {
    const { input } = await go({ screen: { name: "attacks" } }, "tesseract");
    expect(input).toEqual(["click 583,540"]);
  });

  test.each(["none", "attacks"] as const)(
    "the character does not have it, %s open: no input",
    async (name) => {
      const { end, input, log } = await go(
        { screen: { name }, skills: [[588, 490], [451]] },
        "compass"
      );
      expect(end).toBe("barred");
      expect(input).toEqual([]);
      expect(log).toContain(
        "the character in play does not have the Compass on its attack bar"
      );
    }
  );

  test("its image is not on the slot: no click there", async () => {
    const { end, input } = await go({ skillOff: 61 }, "tesseract");
    expect(end).toBe("failed");
    expect(input).toEqual([ATTACKS]);
  });
});
