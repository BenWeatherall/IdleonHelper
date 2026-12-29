import { describe, expect, test } from "bun:test";
import {
  ALL_COINS,
  CLOSE_BOX,
  DEPOSIT_ALL,
  DEPOSIT_COINS,
  SWITCHES,
} from "../../../game/bags";
import type { Box, ItemSlot, LiveBags, Point } from "../../../game/game";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { storeByData } from "./store-by-data";

const slot = (item = "Blank", count = 0, isLocked = false): ItemSlot => ({
  item,
  count,
  isLocked,
});
const isIn = ({ x, y }: Point, box: Box) =>
  x > box.left && x < box.right && y > box.top && y < box.bottom;
const inside = ({ left, top }: Box): Point => ({ x: left + 9, y: top + 9 });

/** Storage as the game has it, by its own click rules. */
const run = async ({
  bag = [slot("Copper", 5), slot(), slot("Quest80", 1, true), slot("Oak", 9)],
  room = 10,
  hasSwitches = true,
  isLocked = false,
  coins = { carried: 700, stored: 1000, box: null },
  split = null,
  loses = [],
  unseen = "",
}: {
  bag?: ItemSlot[];
  /** Empty slots of Storage. */
  room?: number;
  hasSwitches?: boolean;
  isLocked?: boolean;
  coins?: LiveBags["coins"];
  split?: LiveBags["split"];
  /** Clicks, counted from 1, that the game does not take. */
  loses?: number[];
  unseen?: string;
} = {}) => {
  let t = 0;
  const bags: LiveBags = structuredClone({
    isBagOpen: false,
    isStorageOpen: true,
    isLocked,
    bag: { page: 0, pages: 1, slots: bag },
    storage: {
      page: 0,
      pages: 1,
      isSmall: false,
      asksHowMany: false,
      hasSwitches,
      slots: [],
    },
    coins,
    split,
  });
  const clicks: string[] = [];
  const places: Record<string, () => Box | null> = {
    deposit_all: () => (bags.storage.hasSwitches ? DEPOSIT_ALL : null),
    deposit_cash: () => DEPOSIT_COINS,
    deposit_cash_max: () => (bags.coins.box ? ALL_COINS : null),
  };
  const fake = createFakeGame(({ image }) => {
    const name = image.split("/").pop()!;
    const box = name === unseen ? null : places[name]?.();
    return box ? [inside(box)] : [];
  });
  const act = (to: Point): [string, () => void] => {
    const hasBox = bags.coins.box !== null || bags.split !== null;
    if (isIn(to, ALL_COINS) && bags.coins.box === "deposit") {
      return [
        "all coins",
        () => {
          bags.coins = {
            carried: 0,
            stored: bags.coins.stored + bags.coins.carried,
            box: null,
          };
        },
      ];
    }
    if (isIn(to, CLOSE_BOX) && hasBox) {
      return [
        "close box",
        () => {
          bags.coins.box = null;
          bags.split = null;
        },
      ];
    }
    if (isIn(to, DEPOSIT_COINS) && !hasBox) {
      return [
        "deposit",
        () => {
          bags.coins.box = "deposit";
        },
      ];
    }
    if (to.x === SWITCHES.x && to.y === SWITCHES.y) {
      return [
        "switches",
        () => {
          bags.storage.hasSwitches = !bags.storage.hasSwitches;
        },
      ];
    }
    if (isIn(to, DEPOSIT_ALL) && bags.storage.hasSwitches && !hasBox) {
      return [
        "store all",
        () => {
          bags.bag.slots = bags.bag.slots.map((one) =>
            one.item === "Blank" || one.isLocked || room-- <= 0 ? one : slot()
          );
        },
      ];
    }
    throw new Error(`stray click at ${to.x},${to.y}`);
  };
  const log: string[] = [];
  const error = await storeByData({
    game: {
      ...fake.game,
      bags: async () => structuredClone(bags),
      click: async (to) => {
        const [name, does] = act(to as Point);
        clicks.push(name);
        if (!loses.includes(clicks.length)) {
          does();
        }
      },
    },
    log: (_, msg) => log.push(msg),
    wait: async (ms) => {
      t += ms;
    },
    now: () => t,
  }).then(
    () => null,
    (e: Error) => e.message
  );
  return { error, clicks, bags, log };
};

describe("storing by the game's state", () => {
  test("stores the items and the coins, and leaves a locked slot", async () => {
    const { error, clicks, bags } = await run();
    expect(error).toBeNull();
    expect(clicks).toEqual(["store all", "deposit", "all coins"]);
    expect(bags.bag.slots.map(({ item }) => item)).toEqual([
      "Blank",
      "Blank",
      "Quest80",
      "Blank",
    ]);
    expect(bags.coins).toEqual({ carried: 0, stored: 1700, box: null });
  });

  test("opens the switches and closes a box first", async () => {
    const { error, clicks } = await run({
      hasSwitches: false,
      split: { slot: 3, amount: 1 },
    });
    expect(error).toBeNull();
    expect(clicks).toEqual([
      "close box",
      "switches",
      "store all",
      "deposit",
      "all coins",
    ]);
  });

  test("sends each click that was lost again", async () => {
    const { error, clicks, bags } = await run({ loses: [1, 3, 5] });
    expect(error).toBeNull();
    expect(clicks).toEqual([
      "store all",
      "store all",
      "deposit",
      "deposit",
      "all coins",
      "all coins",
    ]);
    expect(bags.coins.stored).toBe(1700);
  });

  test("clicks nothing when there is nothing to store", async () => {
    const { error, clicks } = await run({
      bag: [slot(), slot("LockedInvSpace", 0, true)],
      coins: { carried: 0, stored: 5, box: null },
    });
    expect(error).toBeNull();
    expect(clicks).toEqual([]);
  });

  test("few coins that do not show in a large sum count as stored", async () => {
    const { error, clicks } = await run({
      coins: { carried: 1, stored: 1e30, box: null },
    });
    expect(error).toBeNull();
    expect(clicks.filter((name) => name === "all coins")).toHaveLength(1);
  });

  test("says what did not fit, and stops when nothing does", async () => {
    const some = await run({ room: 1 });
    expect(some.error).toBeNull();
    expect(some.log).toContain(
      "1 slots stay in the bag: Storage has no room for them"
    );
    expect((await run({ room: 0 })).error).toContain("is Storage full?");
  });

  test("clicks nothing on locked items or an unseen button", async () => {
    const locked = await run({ isLocked: true });
    expect(locked.error).toContain("locked");
    expect(locked.clicks).toEqual([]);
    const unseen = await run({ unseen: "deposit_all" });
    expect(unseen.error).toContain("not seen");
    expect(unseen.clicks).toEqual([]);
    expect((await run({ unseen: "deposit_cash_max" })).clicks).not.toContain(
      "all coins"
    );
  });
});
