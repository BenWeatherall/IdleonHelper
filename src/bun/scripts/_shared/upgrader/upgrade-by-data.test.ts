import { expect, test } from "bun:test";
import type { UpgraderStep } from "@/types/upgrader";
import type { ClickOptions, Game, Point, Target } from "../../../game/game";
import { upgradesOf } from "../../../game/upgrades";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { createFakeGame } from "../testing/fake-game";
import { runUpgraderLoop } from "./upgrader-loop";

const IMAGE: Target = { image: "class-specific/grimoire_upgrade" };

type Options = {
  topRow?: number;
  /** Levels that can still be paid for. */
  budget?: number;
  loses?: (input: number) => boolean;
  /** Only this many of a lot of clicks land. */
  lands?: (times: number, input: number) => number;
  imagesOff?: number;
  /** The panel closes, or the game is silent, after this many inputs. */
  closesAfter?: number;
  silentAfter?: number;
};

/** The list as the game's code has it: which row a click is in decides what is
 *  bought, whatever the Script meant to buy. */
const createSim = (options: Options = {}) => {
  const levels = Array.from({ length: 55 }, (_, i) => i);
  const most = levels.map((_, i) => (i === 5 ? 6 : 999_999));
  let top = options.topRow ?? 0;
  let budget = options.budget ?? 1000;
  let inputs = 0;
  const bought: number[] = [];
  const state = () =>
    upgradesOf("grimoire", {
      menuType: 6,
      menuType2: inputs >= (options.closesAfter ?? Infinity) ? 0 : 71,
      top,
      lastTop: 47,
      levels: [...levels],
      most,
    })!;
  const click = async ({ x, y }: Point, how?: ClickOptions) => {
    inputs++;
    if (options.loses?.(inputs)) return;
    if (x >= 780 && x <= 840) {
      const ball = Math.max(0, Math.min(371, y - 32 - 57));
      top = Math.floor(Math.min(47, ball / (371 / 48)));
      return;
    }
    const row = state().rows.findIndex(
      (one) =>
        x >= one.left && x <= one.right && y >= one.top && y <= one.bottom
    );
    if (row < 0) return;
    const times = how?.times ?? 1;
    for (let i = 0; i < (options.lands?.(times, inputs) ?? times); i++) {
      const index = top + row;
      if (budget > 0 && levels[index]! < most[index]!) {
        budget--;
        levels[index]!++;
        bought.push(index);
      }
    }
  };
  const fake = createFakeGame(() =>
    state().rows.map((row) => ({
      x: (row.left + row.right) / 2 + (options.imagesOff ?? 0),
      y: (row.top + row.bottom) / 2,
    }))
  );
  const game: Game = {
    ...fake.game,
    click,
    upgrades: async () =>
      inputs >= (options.silentAfter ?? Infinity) ? null : state(),
  };
  return { game, levels, bought, inputs: () => inputs };
};

const run = (steps: UpgraderStep[], game: Game, dryRun = false) =>
  runUpgraderLoop(
    steps,
    {
      ensureOpen: async () => true,
      totalRows: 55,
      geometry: { scrollbarX: 815 },
      upgradeNameOf: (i) => `upgrade ${i}`,
      logPrefix: "test",
      live: { skill: "grimoire", image: IMAGE },
    },
    dryRun,
    game,
    createCancellationToken()
  );

test("buys just the levels asked for, wherever the list was left", async () => {
  const sim = createSim({ topRow: 20 });
  await run(
    [
      { index: 0, levels: 2, fromLevel: 0 },
      { index: 30, levels: 40, fromLevel: 30 },
      { index: 54, levels: 1, fromLevel: 54 },
    ],
    sim.game
  );
  expect([sim.levels[0], sim.levels[30], sim.levels[54]]).toEqual([2, 70, 55]);
  expect(sim.bought).toHaveLength(43);
  expect(new Set(sim.bought)).toEqual(new Set([0, 30, 54]));
});

test("a lost scroll buys nothing from another row", async () => {
  const sim = createSim({ topRow: 20, loses: (n) => n === 1 });
  await run([{ index: 3, levels: 2, fromLevel: 3 }], sim.game);
  expect(sim.bought).toEqual([3, 3]);
}, 10_000);

test("only the clicks that were lost are sent again", async () => {
  const sim = createSim({ lands: (times, n) => (n === 2 ? times - 4 : times) });
  await run([{ index: 10, levels: 9, fromLevel: 10 }], sim.game);
  expect(sim.levels[10]).toBe(19);
  expect(sim.bought).toHaveLength(9);
}, 10_000);

test("levels bought since the plan was made are not bought again", async () => {
  const sim = createSim();
  await run(
    [
      { index: 10, levels: 4, fromLevel: 8 },
      { index: 11, levels: 2, fromLevel: 9 },
    ],
    sim.game
  );
  expect(sim.bought).toEqual([10, 10]);
});

test("an upgrade at its highest level is left there", async () => {
  const sim = createSim();
  await run([{ index: 5, levels: 3, fromLevel: 5 }], sim.game);
  expect(sim.levels[5]).toBe(6);
});

test("too little to pay: goes on with the rest, and says what is short", async () => {
  const sim = createSim({ budget: 3 });
  await expect(
    run(
      [
        { index: 1, levels: 5, fromLevel: 1 },
        { index: 2, levels: 1, fromLevel: 2 },
      ],
      sim.game
    )
  ).rejects.toThrow("2 of 2 upgrades were not bought in full");
  expect(sim.bought).toEqual([1, 1, 1]);
}, 25_000);

test("the button is not where the game has it: nothing is bought", async () => {
  const sim = createSim({ imagesOff: 90 });
  await expect(
    run([{ index: 1, levels: 5, fromLevel: 1 }], sim.game)
  ).rejects.toThrow("not bought in full");
  expect(sim.bought).toEqual([]);
}, 10_000);

test("the panel closes: stops", async () => {
  const sim = createSim({ closesAfter: 1 });
  await expect(
    run([{ index: 9, levels: 5, fromLevel: 9 }], sim.game)
  ).rejects.toThrow("no longer open");
  expect(sim.inputs()).toBe(1);
});

test("the game falls silent: stops, as the images do not show what was bought", async () => {
  const sim = createSim({ silentAfter: 2 });
  await expect(
    run([{ index: 9, levels: 5, fromLevel: 9 }], sim.game)
  ).rejects.toThrow("no longer tells");
  expect(sim.inputs()).toBe(2);
}, 15_000);

test("a dry run scrolls and takes a picture, and buys nothing", async () => {
  const sim = createSim();
  await run([{ index: 30, levels: 5, fromLevel: 30 }], sim.game, true);
  expect(sim.bought).toEqual([]);
  expect(sim.inputs()).toBe(1);
});
