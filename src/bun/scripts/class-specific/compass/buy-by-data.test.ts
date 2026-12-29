import { expect, mock, test } from "bun:test";
import type { UpgraderStep } from "@/types/upgrader";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { COMPASS_PLACES } from "./testing/compass-places";
import {
  type CompassSimOptions,
  createCompassSim,
} from "./testing/compass-sim";

// paths resolves Electrobun's resources folder, which needs the app runtime.
mock.module("../../../paths", () => ({ assetsDir: () => "assets" }));
const { buyByData } = await import("./buy-by-data");

const setUp = (options?: CompassSimOptions) => {
  const sim = createCompassSim(options);
  const run = (...steps: UpgraderStep[]) =>
    buyByData(
      steps,
      (i) => `upgrade ${i}`,
      sim.game,
      createCancellationToken()
    );
  return { ...sim, run };
};
const one = (index: number, levels = 1): UpgraderStep => ({
  index,
  levels,
  fromLevel: index,
});

test("reaches every upgrade of the map, one after another, and buys just that one", async () => {
  const sim = setUp();
  const all = COMPASS_PLACES.map((_, i) => i);
  await sim.run(...all.map((i) => one(i)));
  expect(sim.bought).toEqual(all);
});

test("the two called Tempest Accuracy are told apart", async () => {
  const sim = setUp();
  await sim.run(one(147, 2));
  expect(sim.bought).toEqual([147, 147]);
});

test("many levels are bought in lots, and no more than asked for", async () => {
  const sim = setUp();
  await sim.run(one(20, 60));
  expect(sim.bought).toHaveLength(60);
  expect(sim.levels[20]).toBe(80);
});

test("starts from any zoom and with another panel open", async () => {
  const far = setUp({ zoom: 0.4 });
  await far.run(one(90));
  expect(far.bought).toEqual([90]);
  const open = setUp({ selected: 0, pan: [-186, -329] });
  await open.run(one(2), one(5));
  expect(open.bought).toEqual([2, 5]);
});

test("a lost input is sent again, and buys nothing twice", async () => {
  for (const lost of [1, 2, 3]) {
    const sim = setUp({ loses: (n) => n === lost });
    await sim.run(one(60, 2));
    expect(sim.bought).toEqual([60, 60]);
  }
}, 20_000);

test("a drag without its move buys nothing else", async () => {
  const sim = setUp({ dragsWithoutMove: (n) => n % 3 === 1 });
  await sim.run(one(60), one(100), one(7));
  expect(sim.bought).toEqual([60, 100, 7]);
  const calm = setUp();
  await calm.run(one(60), one(100), one(7));
  expect(sim.inputs()).toBeGreaterThan(calm.inputs());
}, 30_000);

test("only the clicks that were lost are sent again", async () => {
  const sim = setUp({ lands: (times) => (times > 5 ? times - 4 : times) });
  await sim.run(one(20, 12));
  expect(sim.bought).toHaveLength(12);
}, 10_000);

test("skips a locked one and what is there already, and says what is short", async () => {
  const sim = setUp({ locked: [8], most: { 30: 30 } });
  await expect(
    sim.run(one(8), one(30), { index: 40, levels: 1, fromLevel: 38 }, one(9))
  ).rejects.toThrow(
    "1 of 4 upgrades were not bought in full: upgrade 8 is locked"
  );
  expect(sim.bought).toEqual([9]);
});

test("too little to pay: stops at that one at once, and goes on", async () => {
  const sim = setUp({ budget: 2 });
  await expect(sim.run(one(3, 5))).rejects.toThrow("upgrade 3 at 5 of 8");
  expect(sim.bought).toEqual([3, 3]);
});

test("the button is not where the game has it: nothing is bought", async () => {
  const sim = setUp({ imagesOff: 90 });
  await expect(sim.run(one(3))).rejects.toThrow("not bought in full");
  expect(sim.bought).toEqual([]);
});

test("the game takes no input: gives up", async () => {
  const sim = setUp({ loses: () => true });
  await expect(sim.run(one(60))).rejects.toThrow("Could not open the panel");
  expect(sim.inputs()).toBe(3);
}, 10_000);

test("the Compass closes, or the game falls silent: stops", async () => {
  await expect(setUp({ closesAfter: 1 }).run(one(60))).rejects.toThrow(
    "no longer open"
  );
  await expect(setUp({ silentAfter: 1 }).run(one(60))).rejects.toThrow(
    "no longer tells"
  );
}, 15_000);
