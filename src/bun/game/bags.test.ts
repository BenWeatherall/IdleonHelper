// The read of the bag and Storage, run on a stand-in for the game's engine.

import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import {
  bagSlotAt,
  bagsOf,
  bagTabAt,
  type RawBags,
  READ_BAGS,
  storageSlotAt,
  storageTabAt,
} from "./bags";

const BAR = 32;

const read = (change: object = {}, box = [1, 3, 5]) => {
  const info = Object.assign([], { 23: box[0], 28: box[1], 76: box[2] });
  const game = {
    engine: {
      gameAttributes: {
        h: {
          MenuType: 1,
          MenuType2: 6,
          InventorySelected: 5,
          InventorySlotsOwned: 87,
          InventoryOrder: ["Copper", "Blank", "Quest80", "LockedInvSpace"],
          ItemQuantity: ["12", 3, 1, 0],
          LockedSlots: [0, 0, 1, 0],
          OptionsList: Object.assign([], { 3: 2 }),
          ChestSlotsOwned: 547,
          ChestOrder: ["Quest80", "Blank"],
          ChestQuantity: [40, 0],
          Money: 1234,
          MoneyBANK: 98765,
          OptionsListAccount: Object.assign([], {
            1: 1,
            2: 1,
            18: 1,
            34: 0,
            343: 1,
          }),
          PixelHelperActor: [
            null,
            {
              behaviors: {
                cache: {
                  h: { ActorEvents_116: { script: { _GeneralINFO: info } } },
                },
              },
            },
          ],
          ...change,
        },
      },
    },
  };
  return bagsOf(
    JSON.parse(
      JSON.stringify(runInNewContext(`(${READ_BAGS}).call(game)`, { game }))
    ) as RawBags
  );
};

test("the slots, the pages, the switches and the box", () => {
  expect(read()).toEqual({
    isBagOpen: false,
    isStorageOpen: true,
    isLocked: false,
    bag: {
      page: 5,
      pages: 6,
      slots: [
        { item: "Copper", count: 12, isLocked: false },
        { item: "Blank", count: 0, isLocked: false },
        { item: "Quest80", count: 1, isLocked: true },
        { item: "LockedInvSpace", count: 0, isLocked: true },
      ],
    },
    storage: {
      page: 2,
      pages: 23,
      isSmall: true,
      asksHowMany: true,
      hasSwitches: true,
      slots: [
        { item: "Quest80", count: 40, isLocked: false },
        { item: "Blank", count: 0, isLocked: false },
      ],
    },
    coins: { carried: 1234, stored: 98765, box: null },
    split: { slot: 53, amount: 1 },
  });
});

test("the box counts only for a stack, and in Storage", () => {
  expect(read({}, [5000, 1, -1])).toMatchObject({
    coins: { box: "deposit" },
    split: null,
  });
  expect(read({}, [5000, 2, -1])?.coins.box).toBe("withdraw");
  expect(read({ MenuType2: 0 }, [5000, 1, -1])?.coins.box).toBeNull();
  const bag = read({ MenuType2: 0 });
  expect(bag).toMatchObject({
    isBagOpen: true,
    isStorageOpen: false,
    split: null,
  });
});

test("cannot tell without the items", () => {
  expect(read({ InventoryOrder: undefined })).toBeNull();
});

test("each slot and tab is clicked where the game counts it (N.js)", () => {
  for (let i = 0; i < 16; i++) {
    const { x, y } = bagSlotAt(32 + i);
    const top = y - BAR;
    expect(Math.floor((x - 640) / 74) + 4 * Math.floor((top - 135) / 74)).toBe(
      i
    );
    expect(x > 640 && x < 935 && top > 135 && top < 430).toBe(true);
  }
  for (let i = 0; i < 24; i++) {
    for (const isSmall of [false, true]) {
      const { x, y } = storageSlotAt(48 + i, isSmall);
      const size = isSmall ? 37 : 74;
      const top = y - BAR;
      expect(
        Math.floor((x - 154) / size) +
          (isSmall ? 12 : 6) * Math.floor((top - 135) / size)
      ).toBe(i);
      expect(x > 155 && x < 594 && top > 137 && top < 427).toBe(true);
    }
  }
  for (const [slots, width] of [
    [80, 63],
    [87, 52],
    [112, 45],
  ] as const) {
    const pages = Math.ceil(slots / 16);
    for (let page = 0; page < pages; page++) {
      const { x, y } = bagTabAt(page, pages);
      expect(Math.floor((x - 632) / width)).toBe(page);
      expect(y - BAR > 70 && y - BAR < 128).toBe(true);
    }
  }
  for (let page = 0; page < 27; page++) {
    const { x, y } = storageTabAt(page);
    const top = y - BAR;
    const is =
      top > 77 && top < 124
        ? Math.floor((x - 148) / 65)
        : top > 38 && top < 78
          ? Math.floor((x - 148) / 65 + 7)
          : top > 0 && top < 39
            ? Math.floor((x - 148) / 35 + 14)
            : -1;
    expect(is).toBe(page);
    expect(x > 155 && x < 594).toBe(true);
  }
});
