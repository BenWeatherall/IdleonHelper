import { describe, expect, test } from "bun:test";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { placeByData, type Placing } from "./place-by-data";
import { createTrapSim, type SimOptions } from "./testing/trap-sim";
import { parseTimerToMs } from "./timer";
import { collectAll, deleteAll, NoAnswer } from "./trap-panel";

const PLACING: Placing = {
  critterIndex: 7,
  critterImage: "trapping/trapping_critter_dung_beat",
  trapIndex: 4,
  trapImage: "trapping/trapping_trap_steel",
  timerIndex: 3,
  seconds: 72_000,
};
const setUp = (options: Partial<SimOptions> = {}) => {
  const sim = createTrapSim({ placed: [8, 6, 0], fits: [8, 6, 6], ...options });
  return { ...sim, deps: { game: sim.game, token: createCancellationToken() } };
};
const place = async (sim: ReturnType<typeof setUp>, placing = PLACING) => {
  let isDeleted = false;
  await placeByData(sim.deps, placing, () => {
    isDeleted = true;
  });
  return isDeleted;
};

describe("Place Traps by the game's own state", () => {
  test("deletes all, then fills every character with the critter, box and time asked for", async () => {
    const sim = setUp();
    expect(await place(sim)).toBe(true);
    expect(sim.deleted()).toBe(14);
    expect(sim.placed).toEqual([8, 6, 6]);
    expect(new Set(sim.kinds)).toEqual(
      new Set([
        "0: dung_beat 72000",
        "1: dung_beat 72000",
        "2: dung_beat 72000",
      ])
    );
  });

  test("every third input is lost: it still ends the same", async () => {
    const sim = setUp({ loses: (n) => n % 3 === 0 });
    await place(sim);
    expect(sim.placed).toEqual([8, 6, 6]);
    expect(sim.kinds.every((kind) => kind.endsWith("dung_beat 72000"))).toBe(
      true
    );
  }, 60_000);

  test.each([
    ["a critter that is not unlocked", { unlocked: 7 }],
    ["a trap box the character does not have", { lastPage: 3 }],
  ])("%s: stops with every trap still there", async (_, options) => {
    const sim = setUp(options);
    await expect(place(sim)).rejects.toThrow("No trap was deleted");
    expect(sim.sent).toEqual([]);
    expect(sim.placed).toEqual([8, 6, 0]);
  });

  test("the game has another time there: nothing is placed", async () => {
    const sim = setUp();
    await expect(place(sim, { ...PLACING, seconds: 10_800 })).rejects.toThrow(
      "another time"
    );
    expect(sim.kinds).toEqual([]);
  });

  test("a character that takes no trap does not stop the others", async () => {
    const sim = setUp({ fits: [8, 0, 6] });
    await place(sim);
    expect(sim.placed).toEqual([8, 0, 6]);
  });

  test("the images are elsewhere: nothing is deleted", async () => {
    const sim = setUp({ imagesOff: 80 });
    await expect(deleteAll(sim.deps)).rejects.toThrow("Delete Trap");
    expect(sim.deleted()).toBe(0);
    expect(sim.placed).toEqual([8, 6, 0]);
  }, 20_000);

  test("the game stops answering: the images can go on", async () => {
    const sim = setUp({ isSilent: (inputs) => inputs >= 1 });
    await expect(place(sim)).rejects.toBeInstanceOf(NoAnswer);
  }, 10_000);
});

describe("Collect All", () => {
  test("collects what is full", async () => {
    const sim = setUp({ ready: 5 });
    sim.openEagleEye();
    expect(await collectAll(sim.deps)).toBe(true);
    expect(sim.ready()).toBe(0);
    expect(sim.placed).toEqual([8, 6, 0]);
  });

  test("a lost click is sent again", async () => {
    const sim = setUp({ ready: 5, loses: (n) => n === 1 });
    sim.openEagleEye();
    expect(await collectAll(sim.deps)).toBe(true);
    expect(sim.sent).toHaveLength(2);
  }, 10_000);

  test("nothing is full: no click", async () => {
    const sim = setUp();
    sim.openEagleEye();
    expect(await collectAll(sim.deps)).toBe(false);
    expect(sim.sent).toEqual([]);
  });

  test("Eagle Eye deletes: Trash All is at the same place and is never clicked", async () => {
    const sim = setUp({ ready: 5, opensDeleting: true });
    sim.openEagleEye();
    await expect(collectAll(sim.deps)).rejects.toThrow("Collect All");
    expect(sim.sent).toEqual([]);
    expect(sim.deleted()).toBe(0);
  }, 20_000);

  test("Eagle Eye does not open: no click", async () => {
    const sim = setUp({ ready: 5 });
    await expect(collectAll(sim.deps)).rejects.toThrow("Eagle Eye");
    expect(sim.sent).toEqual([]);
  }, 20_000);
});

test("the times as the view names them", () => {
  expect(["20m", "8h", "5d"].map(parseTimerToMs)).toEqual([
    1_200_000, 28_800_000, 432_000_000,
  ]);
  expect(() => parseTimerToMs("8")).toThrow("Invalid timer");
});
