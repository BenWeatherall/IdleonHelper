// The collecting on a stand-in farm that takes clicks as the game's code does.

import { expect, test } from "bun:test";
import type { LiveFarming, Point } from "../../../game/game";
import { type CollectDeps, collectByData } from "./collect-by-data";

class Stopped extends Error {}

type Plot = LiveFarming["plots"][number];

const plotAt = (index: number, change: Partial<Plot> = {}): Plot => ({
  isMedal: false,
  isRipe: true,
  multiplier: 1,
  extraGrowth: 500,
  point: { x: 207 + 85 * index, y: 423 },
  ...change,
});

const createFarm = ({
  plots,
  loses = [],
  takesNone = [],
  showsAfterMs = 100,
  regrowsAfterMs = Number.POSITIVE_INFINITY,
  isSeen = true,
  at = {},
}: {
  plots: Partial<Plot>[];
  /** Clicks, counted from 1, that the game does not take. */
  loses?: number[];
  /** Plots that never take one. */
  takesNone?: number[];
  showsAfterMs?: number;
  regrowsAfterMs?: number;
  isSeen?: boolean;
  /** What the user does, by the time in ms. */
  at?: Record<number, (farm: LiveFarming) => void>;
}) => {
  let t = 0;
  let isTelling = true;
  const farm: LiveFarming = {
    isOpen: true,
    clickDoes: "harvest",
    plots: plots.map((change, index) => plotAt(index, change)),
    cropKinds: 0,
    beans: 0,
  };
  const later = Object.entries(at).map(([ms, run]) => ({
    at: Number(ms),
    run: () => run(farm),
  }));
  at[0]?.(farm);
  const clicks: number[] = [];
  const harvested: string[] = [];
  const wrong: string[] = [];
  const takeClick = (index: number) => {
    const plot = farm.plots[index]!;
    if (!farm.isOpen || farm.clickDoes !== "harvest") {
      wrong.push(`${index} ${farm.isOpen ? farm.clickDoes : "closed"}`);
      return;
    }
    if (!plot.isRipe || takesNone.includes(index)) return;
    harvested.push(`${index} ${plot.multiplier}x`);
    Object.assign(plot, { isRipe: false, multiplier: 1, extraGrowth: 0 });
    later.push({ at: t + regrowsAfterMs, run: () => (plot.isRipe = true) });
  };
  const deps: CollectDeps = {
    game: {
      farming: async () => (isTelling ? structuredClone(farm) : null),
      waitFor: (async () =>
        isSeen
          ? [{ point: { x: 70, y: 50 }, score: 1 }]
          : []) as unknown as CollectDeps["game"]["waitFor"],
      click: async (point: Point) => {
        const index = farm.plots.findIndex(({ point: { x } }) => x === point.x);
        clicks.push(index);
        t += 20;
        if (!loses.includes(clicks.length)) {
          later.push({ at: t + showsAfterMs, run: () => takeClick(index) });
        }
      },
    },
    now: () => t,
    wait: async (ms) => {
      t += Math.max(ms, 1);
      for (const step of later.filter((one) => one.at <= t)) {
        later.splice(later.indexOf(step), 1);
        step.run();
      }
      if (t > 60_000) throw new Stopped();
    },
  };
  return {
    run: async (minMultiplier: number) => {
      try {
        await collectByData(deps, minMultiplier);
      } catch (error) {
        if (!(error instanceof Stopped)) throw error;
      }
    },
    silence: () => (isTelling = false),
    clicks,
    harvested,
    wrong,
  };
};

test("0 takes every grown plot, one click each", async () => {
  const farm = createFarm({
    plots: [{}, { multiplier: 2048 }, { isRipe: false }, { multiplier: 2 }],
  });
  await farm.run(0);
  expect(farm.harvested).toEqual(["0 1x", "1 2048x", "3 2x"]);
  expect(farm.clicks).toEqual([0, 1, 3]);
});

test("only plots at the asked overgrowth or more, 2x and 4x too", async () => {
  const plots = [1, 2, 4, 8, 16].map((multiplier) => ({ multiplier }));
  const two = createFarm({ plots });
  await two.run(2);
  expect(two.clicks).toEqual([1, 2, 3, 4]);
  const four = createFarm({ plots });
  await four.run(4);
  expect(four.clicks).toEqual([2, 3, 4]);
});

test("a lost click is sent again, and only that one", async () => {
  const farm = createFarm({ plots: [{}, {}, {}], loses: [2] });
  await farm.run(0);
  expect(farm.clicks).toEqual([0, 1, 2, 1]);
  expect(farm.harvested).toEqual(["0 1x", "2 1x", "1 1x"]);
});

test("a click that shows late is not taken for a lost one", async () => {
  const farm = createFarm({ plots: [{}, {}], showsAfterMs: 1200 });
  await farm.run(0);
  expect(farm.clicks).toEqual([0, 1]);
});

test("a plot that has grown again is collected again", async () => {
  const farm = createFarm({ plots: [{}], regrowsAfterMs: 25_000 });
  await farm.run(0);
  expect(farm.clicks).toEqual([0, 0, 0]);
  expect(farm.harvested).toHaveLength(3);
});

test("clicks that never land stop the Run", async () => {
  const farm = createFarm({ plots: [{}], takesNone: [0] });
  await expect(farm.run(0)).rejects.toThrow("Plot 1 was not collected");
  expect(farm.clicks).toHaveLength(5);
});

test("a Medal plot that gives nothing is left, and the others go on", async () => {
  const farm = createFarm({
    plots: [{ isMedal: true }, {}],
    takesNone: [0],
    regrowsAfterMs: 20_000,
  });
  await farm.run(0);
  expect(farm.clicks.filter((index) => index === 0)).toHaveLength(5);
  expect(farm.harvested.length).toBeGreaterThan(1);
});

test("nothing is clicked with a tool chosen or the crop info open", async () => {
  const farm = createFarm({
    plots: [{}, {}],
    at: {
      0: (one) => (one.clickDoes = "use a tool"),
      20_000: (one) => (one.clickDoes = "lock"),
      40_000: (one) => (one.clickDoes = "harvest"),
    },
  });
  await farm.run(0);
  expect(farm.wrong).toEqual([]);
  expect(farm.clicks).toEqual([0, 1]);
});

test("waits while Farming is closed, and goes on when it is open again", async () => {
  const farm = createFarm({
    plots: [{}, {}],
    at: {
      0: (one) => (one.isOpen = false),
      30_000: (one) => (one.isOpen = true),
    },
  });
  await farm.run(0);
  expect(farm.wrong).toEqual([]);
  expect(farm.clicks).toEqual([0, 1]);
});

test("nothing is clicked when the game does not tell", async () => {
  const farm = createFarm({ plots: [{}] });
  farm.silence();
  await farm.run(0);
  expect(farm.clicks).toEqual([]);
});

test("nothing is clicked when the picture does not agree", async () => {
  const farm = createFarm({ plots: [{}], isSeen: false });
  await expect(farm.run(0)).rejects.toThrow("not seen");
  expect(farm.clicks).toEqual([]);
});
