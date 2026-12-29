import { describe, expect, test } from "bun:test";
import {
  bagSlotAt,
  bagTabAt,
  SPLIT_OK,
  SPLIT_SWITCH,
  storageSlotAt,
  storageTabAt,
  SWITCHES,
} from "../../../game/bags";
import type { ItemSlot, LiveBags, Point } from "../../../game/game";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { getByData } from "./get-by-data";

const slot = (item = "Blank", count = 0, isLocked = false): ItemSlot => ({
  item,
  count,
  isLocked,
});
const isAt = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

/** Storage as the game has it, by its own click rules. */
const run = async (
  {
    tickets = 40,
    at = 30,
    bag = Array.from({ length: 48 }, () => slot()),
    change = {},
    loses = [],
    okAt = SPLIT_OK,
  }: {
    tickets?: number;
    at?: number;
    bag?: ItemSlot[];
    change?: Partial<LiveBags["storage"]> & { isLocked?: boolean };
    /** Inputs, counted from 1, that the game does not take. */
    loses?: number[];
    okAt?: Point | null;
  } = {},
  most = 3
) => {
  let t = 0;
  const chest = Array.from({ length: 72 }, () => slot("Copper", 5));
  if (tickets > 0) {
    chest[at] = slot("Quest80", tickets);
  }
  const { isLocked = false, ...storage } = change;
  const bags: LiveBags = {
    isBagOpen: false,
    isStorageOpen: true,
    isLocked,
    bag: { page: 1, pages: 3, slots: bag },
    storage: {
      page: 0,
      pages: 3,
      isSmall: false,
      asksHowMany: true,
      hasSwitches: true,
      slots: chest,
      ...storage,
    },
    coins: { carried: 0, stored: 0, box: null },
    split: null,
  };
  const inputs: string[] = [];
  const fake = createFakeGame(({ image }) =>
    image.endsWith("/storage_ok") && okAt ? [okAt] : []
  );
  const take = (name: string, does: () => void) => {
    inputs.push(name);
    t += 50;
    if (!loses.includes(inputs.length)) {
      does();
    }
  };
  const click = async (to: Point) => {
    const { storage: s, bag: b } = bags;
    if (isAt(to, SWITCHES)) {
      take("switches", () => {
        s.hasSwitches = !s.hasSwitches;
      });
    } else if (isAt(to, SPLIT_SWITCH) && s.hasSwitches) {
      take("split", () => {
        s.asksHowMany = !s.asksHowMany;
      });
    } else if (b.slots.length > 0 && to.x > 632 && to.y < 160) {
      const page = [0, 1, 2].find((p) => isAt(to, bagTabAt(p, 3)))!;
      take(`bag page ${page}`, () => {
        b.page = page;
      });
    } else if (to.y < 160) {
      const page = [0, 1, 2].find((p) => isAt(to, storageTabAt(p)))!;
      take(`storage page ${page}`, () => {
        s.page = page;
      });
    } else {
      const index = Array.from({ length: 24 }, (_, i) => i).find((i) =>
        isAt(to, storageSlotAt(i, s.isSmall))
      )!;
      take(`stack ${index}`, () => {
        bags.split = { slot: index + 24 * s.page, amount: 1 };
      });
    }
  };
  const game = {
    ...fake.game,
    bags: async () => structuredClone(bags),
    click: click as typeof fake.game.click,
    drag: async (from: Point, to: Point) => {
      const index = Array.from({ length: 16 }, (_, i) => i).find((i) =>
        isAt(to, bagSlotAt(i))
      )!;
      take(`drag ${index}`, () => {
        expect(isAt(from, SPLIT_OK) && bags.split !== null).toBe(true);
        const into = bags.bag.slots[index + 16 * bags.bag.page]!;
        const stack = chest[bags.split!.slot]!;
        into.item = "Quest80";
        into.count += 1;
        stack.count -= 1;
        if (stack.count === 0) {
          stack.item = "Blank";
        }
      });
    },
  };
  const log: string[] = [];
  const got = await getByData(
    {
      game,
      log: (_, msg) => log.push(msg),
      wait: async (ms) => {
        t += ms;
      },
      now: () => t,
    },
    most
  ).catch((error: unknown) => String(error));
  const piles = bag.flatMap(({ item, count }, i) =>
    item === "Quest80" ? [[i, count]] : []
  );
  return { got, inputs, piles, log };
};

describe("tickets out of Storage", () => {
  test("each into a slot of its own", async () => {
    const { got, inputs, piles } = await run();
    expect(got).toBe(3);
    expect(inputs).toEqual([
      "bag page 0",
      "storage page 1",
      "stack 6",
      "drag 0",
      "drag 1",
      "drag 2",
    ]);
    expect(piles).toEqual([
      [0, 1],
      [1, 1],
      [2, 1],
    ]);
  });

  test("small slots stay small, and the switch is found", async () => {
    const { got, inputs } = await run(
      { change: { isSmall: true, asksHowMany: false, hasSwitches: false } },
      1
    );
    expect(got).toBe(1);
    expect(inputs.slice(0, 2)).toEqual(["switches", "split"]);
    expect(inputs).toContain("stack 6");
  });

  test.each([1, 2, 3, 4, 5, 6])("input %d is lost", async (lost) => {
    const { got, inputs, piles } = await run({ loses: [lost] });
    expect(got).toBe(3);
    expect(inputs).toHaveLength(7);
    expect(piles.every(([, count]) => count === 1)).toBe(true);
  });

  test("goes on to the next page, past locked slots", async () => {
    const bag = Array.from({ length: 48 }, (_, i) =>
      i < 15 ? slot("Copper", 1) : slot("Blank", 0, i === 16)
    );
    const { got, piles } = await run({ bag });
    expect(got).toBe(3);
    expect(piles.map(([i]) => i)).toEqual([15, 17, 18]);
  });

  test("stops when either side is used up", async () => {
    expect((await run({ tickets: 2 })).got).toBe(2);
    expect((await run({ tickets: 0 })).inputs).toEqual([]);
    const full = Array.from({ length: 48 }, () => slot("Copper", 1));
    expect((await run({ bag: full })).inputs).toEqual([]);
  });

  test("takes nothing when it cannot be sure", async () => {
    const locked = await run({ change: { isLocked: true } });
    expect(locked.got).toContain("locked");
    expect(locked.inputs).toEqual([]);
    for (const okAt of [null, { x: 300, y: 300 }]) {
      const unseen = await run({ okAt });
      expect(unseen.got).toContain("OK is not seen");
      expect(unseen.piles).toEqual([]);
    }
  });
});
