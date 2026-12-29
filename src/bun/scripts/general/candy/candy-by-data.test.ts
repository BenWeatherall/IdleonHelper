import { describe, expect, test } from "bun:test";
import { bagSlotAt, bagTabAt } from "../../../game/bags";
import type { ItemSlot, LiveBags, Point } from "../../../game/game";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { candyByData } from "./candy-by-data";

const isAt = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

/** The bag as the game has it: a candy that is used closes it. */
const run = async ({
  candies = { 2: 2, 20: 1 },
  loses = [],
  refuses = false,
  isSeen = true,
  candyType = "1h",
}: {
  /** Slot to count of the one-hour candy. */
  candies?: Record<number, number>;
  /** Clicks, counted from 1, that the game does not take. */
  loses?: number[];
  refuses?: boolean;
  isSeen?: boolean;
  candyType?: string;
} = {}) => {
  let t = 0;
  let opened = 0;
  const slots: ItemSlot[] = Array.from({ length: 48 }, (_, i) => ({
    item: candies[i] ? "Timecandy1" : i === 5 ? "Timecandy6" : "Blank",
    count: candies[i] ?? (i === 5 ? 1 : 0),
    isLocked: false,
  }));
  const bags: LiveBags = {
    isBagOpen: false,
    isStorageOpen: false,
    isLocked: false,
    bag: { page: 0, pages: 3, slots },
    storage: {
      page: 0,
      pages: 1,
      isSmall: false,
      asksHowMany: false,
      hasSwitches: false,
      slots: [],
    },
    coins: { carried: 0, stored: 0, box: null },
    split: null,
  };
  const clicks: string[] = [];
  const fake = createFakeGame(() =>
    isSeen && bags.isBagOpen
      ? slots.flatMap(({ item }, i) =>
          item === "Timecandy1" && Math.floor(i / 16) === bags.bag.page
            ? [bagSlotAt(i)]
            : []
        )
      : []
  );
  const click = async (to: Point, options?: { holdTime?: number }) => {
    if (!bags.isBagOpen) {
      throw new Error("click with the bag closed");
    }
    const page = [0, 1, 2].find((p) => isAt(to, bagTabAt(p, 3)));
    const index = Array.from({ length: 16 }, (_, i) => i).find((i) =>
      isAt(to, bagSlotAt(i))
    )!;
    clicks.push(page === undefined ? `hold ${index}` : `page ${page}`);
    if (loses.includes(clicks.length)) {
      return;
    }
    if (page !== undefined) {
      bags.bag.page = page;
      return;
    }
    const slot = slots[index + 16 * bags.bag.page]!;
    if (refuses || (options?.holdTime ?? 0) < 200) {
      return;
    }
    slot.count--;
    if (slot.count === 0) {
      slot.item = "Blank";
    }
    bags.isBagOpen = false;
  };
  const got = await candyByData({
    game: {
      ...fake.game,
      bags: async () => structuredClone(bags),
      click: click as typeof fake.game.click,
    },
    log: () => {},
    wait: async (ms) => {
      t += ms;
    },
    now: () => t,
    candyType,
    openItems: async () => {
      opened++;
      bags.isBagOpen = true;
      return true;
    },
  }).catch((error: Error) => error.message);
  return { got, clicks, opened, slots };
};

describe("candy by the game's state", () => {
  test("uses every candy of the kind, on every page, and no other", async () => {
    const { got, clicks, opened, slots } = await run();
    expect(got).toBe(3);
    expect(clicks).toEqual(["hold 2", "hold 2", "page 1", "hold 4"]);
    expect(opened).toBe(3);
    expect(slots[5]).toMatchObject({ item: "Timecandy6", count: 1 });
  });

  test("a click that was lost is sent again", async () => {
    const { got, clicks } = await run({ candies: { 20: 1 }, loses: [1, 3] });
    expect(got).toBe(1);
    expect(clicks).toEqual(["page 1", "page 1", "hold 4", "hold 4"]);
  });

  test("stops when the game takes none", async () => {
    const { got, clicks } = await run({ refuses: true });
    expect(got).toContain("did not take the candy");
    expect(clicks).toHaveLength(6);
  });

  test("opens nothing without a candy of the kind", async () => {
    expect(await run({ candyType: "4h" })).toMatchObject({
      got: 0,
      opened: 0,
      clicks: [],
    });
  });

  test("holds nothing when the image does not agree", async () => {
    const { got, clicks } = await run({ isSeen: false });
    expect(got).toContain("not seen there");
    expect(clicks).toEqual([]);
  });
});
