import { describe, expect, test } from "bun:test";
import { bagSlotAt, bagTabAt } from "../../../game/bags";
import type {
  ItemSlot,
  LiveBags,
  LiveFarming,
  Point,
} from "../../../game/game";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { TICKET_DROP_TARGET } from "./farming-constants";
import { TICKET_IMAGE } from "./tickets";
import { tradeByData } from "./trade-by-data";

type Plot = LiveFarming["plots"][number];
const plot = (index: number, change: Partial<Plot> = {}): Plot => ({
  isMedal: false,
  isRipe: true,
  multiplier: 256,
  extraGrowth: 0,
  point: { x: 207 + 85 * (index % 9), y: 400 - 111 * Math.floor(index / 9) },
  ...change,
});
const ticket = (count = 1, isLocked = false): ItemSlot => ({
  item: "Quest80",
  count,
  isLocked,
});
const isAt = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

const run = async ({
  slots = [ticket(), ticket(), ticket()],
  plots = [plot(0), plot(1), plot(9)],
  stock = 0,
  loses = [],
  isSeen = true,
  leaves = [],
  takes = true,
  clickDoes = "harvest",
}: {
  slots?: ItemSlot[];
  plots?: Plot[];
  stock?: number;
  /** Clicks on plots and drags, counted from 1, that are lost. */
  loses?: number[];
  isSeen?: boolean;
  /** Trips after which the character is moved off the ledge. */
  leaves?: number[];
  /** Whether he takes the ticket. */
  takes?: boolean;
  clickDoes?: LiveFarming["clickDoes"];
} = {}) => {
  let t = 0;
  let place: "farm" | "trader" | "off the ledge" = "farm";
  let page = 0;
  let isBagOpen = false;
  let cropKinds = stock;
  let beans = 100;
  let trips = 0;
  let sent = 0;
  const events: string[] = [];
  const farm = plots.map((one) => ({ ...one }));
  const bags = (): LiveBags => ({
    isBagOpen,
    isStorageOpen: false,
    isLocked: false,
    bag: { page, pages: 3, slots: structuredClone(slots) },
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
  });
  const fake = createFakeGame(({ image }) =>
    image === TICKET_IMAGE.image && isSeen && isBagOpen
      ? slots.flatMap(({ item }, i) =>
          item === "Quest80" && Math.floor(i / 16) === page
            ? [bagSlotAt(i)]
            : []
        )
      : []
  );
  const isTaken = () => !loses.includes(++sent);
  const game = {
    ...fake.game,
    bags: async () => bags(),
    whereabouts: async () =>
      ({ trader: { isBy: place === "trader" } }) as never,
    farming: async (): Promise<LiveFarming> => ({
      isOpen: place === "farm" && !isBagOpen,
      clickDoes,
      plots: structuredClone(farm),
      cropKinds,
      beans,
    }),
    click: (async (to: Point) => {
      if (isBagOpen) {
        page = [0, 1, 2].find((p) => isAt(to, bagTabAt(p, 3)))!;
        return;
      }
      const index = farm.findIndex(({ point }) => isAt(point, to));
      if (isTaken()) {
        events.push(`harvest ${index}`);
        farm[index] = { ...farm[index]!, isRipe: false, multiplier: 1 };
        cropKinds++;
      }
    }) as typeof fake.game.click,
    drag: async (from: Point, to: Point) => {
      expect(isAt(to, TICKET_DROP_TARGET)).toBe(true);
      const index = slots.findIndex(
        ({ item }, i) =>
          item === "Quest80" &&
          Math.floor(i / 16) === page &&
          isAt(bagSlotAt(i), from)
      );
      if (isTaken() && index >= 0) {
        events.push(`trade ${index} for ${cropKinds} at ${place}`);
        slots[index] = { item: "Blank", count: 0, isLocked: false };
        if (takes) {
          beans += 10;
          cropKinds = 0;
          for (const one of farm.filter(({ isMedal }) => isMedal)) {
            one.isRipe = false;
          }
        }
      }
    },
  };
  const log: string[] = [];
  const made = await tradeByData(
    {
      game,
      log: (_, msg) => log.push(msg),
      wait: async (ms) => {
        t += ms;
        if (t > 200_000) {
          throw new Error("cancelled");
        }
      },
      now: () => t,
      openFarming: async () => {
        place = "farm";
        isBagOpen = false;
        return "open";
      },
      goToTrader: async () => {
        isBagOpen = false;
        place = leaves.includes(++trips) ? "off the ledge" : "trader";
        return "there";
      },
      openItems: async () => {
        isBagOpen = true;
        return true;
      },
    },
    37
  ).catch((error: unknown) => String(error));
  return { made, events, log, slots, trips };
};

describe("trading crops for beans", () => {
  test("the stock first, then plot by plot from the top left", async () => {
    const plots = Array.from({ length: 10 }, (_, i) =>
      plot(i, { isRipe: i === 0 || i === 9 })
    );
    const { made, events } = await run({ stock: 5, plots });
    expect(made).toBe(3);
    expect(events).toEqual([
      "trade 0 for 5 at trader",
      "harvest 9",
      "trade 1 for 1 at trader",
      "harvest 0",
      "trade 2 for 1 at trader",
    ]);
  });

  test("keeps the tickets when no grown plot is left", async () => {
    const { made, events, slots, log } = await run({
      plots: [plot(0), plot(1, { isRipe: false })],
    });
    expect(made).toBe(1);
    expect(events).toEqual(["harvest 0", "trade 0 for 1 at trader"]);
    expect(slots.filter(({ item }) => item === "Quest80")).toHaveLength(2);
    expect(log.at(-1)).toContain("2 tickets are kept");
  });

  test("grown Medal plots are harvested before the first trade", async () => {
    const { events, log } = await run({
      slots: [ticket()],
      stock: 5,
      plots: [plot(0), plot(1, { isMedal: true })],
    });
    expect(events).toEqual(["harvest 1", "trade 0 for 6 at trader"]);
    expect(log[0]).toContain("1 Medal plots back");
  });

  test.each([1, 2, 3, 4])("input %d is lost", async (lost) => {
    const { made, events } = await run({ loses: [lost] });
    expect(made).toBe(3);
    expect(events).toHaveLength(6);
  });

  test("a pile and a locked ticket stay, and later pages are used", async () => {
    const slots: ItemSlot[] = Array.from({ length: 20 }, () => ({
      item: "Copper",
      count: 1,
      isLocked: false,
    }));
    slots[0] = ticket(5);
    slots[1] = ticket(1, true);
    slots[17] = ticket();
    const { made, events } = await run({ slots, stock: 1 });
    expect(made).toBe(1);
    expect(events).toEqual(["trade 17 for 1 at trader"]);
  });

  test("no ticket: nothing is done", async () => {
    const { made, events, trips } = await run({ slots: [], stock: 5 });
    expect(made).toBe(0);
    expect([events, trips]).toEqual([[], 0]);
  });

  test("moved off the ledge: goes back before it drops", async () => {
    const { made, events, trips } = await run({
      slots: [ticket()],
      stock: 5,
      leaves: [1],
    });
    expect(made).toBe(1);
    expect(events).toEqual(["trade 0 for 5 at trader"]);
    expect(trips).toBe(2);
  });

  test("never drops off the ledge, nor what is not seen", async () => {
    const off = await run({ stock: 5, leaves: [1, 2, 3, 4] });
    expect(off.made).toContain("did not leave the bag");
    expect(off.events).toEqual([]);
    const unseen = await run({ stock: 5, isSeen: false });
    expect(unseen.made).toContain("not seen there");
    expect(unseen.events).toEqual([]);
  });

  test("stops after one ticket that brings no beans", async () => {
    const { made, events } = await run({ stock: 5, takes: false });
    expect(made).toContain("no beans came");
    expect(events).toHaveLength(1);
  });

  test("clicks no plot while a tool is chosen", async () => {
    const { made, events, log } = await run({ clickDoes: "use a tool" });
    expect(made).toContain("cancelled");
    expect(events).toEqual([]);
    expect(log.at(-1)).toContain("a tool is chosen");
  });
});
