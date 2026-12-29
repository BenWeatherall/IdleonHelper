// The station by the game's own state (ADR 0080), on a station that plays by
// the game's rules.

import { describe, expect, test } from "bun:test";
import { fuelCost } from "@/shared/sushi/optimizer";
import { createUpgradeOverlay } from "@/shared/sushi/overlay";
import { idAt } from "@/shared/sushi/upgrades";
import type { SushiSettings } from "@/types/scripts";
import { bindSave } from "../../../save/run-save";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { type AutoMemory, createAutoMemory, runAutoCycle } from "./auto";
import { createBoardReader } from "./board-reader";
import { readBucks } from "./bucks-text";
import { readFires, setFires } from "./fires";
import { createFrozenState } from "./frozen";
import { readFuelBar, setFuelBar } from "./fuel-bar";
import { readFuel } from "./fuel-text";
import { takeKnowledgeLevels } from "./knowledge-tab";
import { DOUBLER_BUTTON } from "./shop";
import { readMove, switchTab, turnMoveOff, turnTierVisionOn } from "./station";
import { runSushiMode } from "./sushi-modes";
import {
  createStationSim,
  type StationSimOptions,
} from "./testing/station-sim";

const EMPTY_ROW = Array.from({ length: 15 }, () => ".").join(" ");
const ROWS = [`3 3 2 2 1 1 ${EMPTY_ROW.slice(12)}`];

const start = (options: Partial<StationSimOptions> = {}) => {
  const sim = createStationSim({ rows: ROWS, highestTierEver: 5, ...options });
  const lines: string[] = [];
  const log = (_: string, msg: string) => void lines.push(msg);
  const token = createCancellationToken();
  /** The Save trails the game: an empty Board, and no fuel or bucks. */
  const saved = sim.snapshot({
    0: Array.from({ length: 120 }, () => -1),
    4: Array.from({ length: 20 }, () => 0),
  });
  const save = bindSave(
    { latest: () => saved, waitForNewer: async () => null },
    token
  );
  const mode = (name: "merge" | "park" | "upgrade", more: object = {}) =>
    runSushiMode({
      game: sim.game,
      save,
      token,
      mode: name,
      log: (_, msg) => void lines.push(msg),
      overlay: createUpgradeOverlay(),
      ...more,
    });
  return { ...sim, lines, log, token, save, mode };
};

const clicksOf = (input: readonly string[]) =>
  input.filter((i) => i.startsWith("click"));

describe("the station by the game's own state", () => {
  test("Merges go by the game's Board, not the Save's", async () => {
    const { mode, input, live, lines } = start();
    await mode("merge");
    expect(live.sushi[0]!.filter((t) => t >= 0).sort()).toEqual([1, 2, 3]);
    expect(input).toHaveLength(3);
    expect(lines.join("\n")).not.toContain("screen and Save disagree");
  });

  test("a drag the game did not take is sent again", async () => {
    const { mode, input, live } = start({ loses: [2] });
    await mode("merge");
    expect(live.sushi[0]!.filter((t) => t >= 0).sort()).toEqual([1, 2, 3]);
    expect(input).toHaveLength(4);
    expect(input[1]).toBe(input[2]!);
  });

  test("goes by the images when the screen shows another Board", async () => {
    const { game, save, log, lines } = start({
      shows: (read) => ({
        ...read,
        slots: read.slots.map((slot, i) =>
          i === 0 ? { ...slot, value: 9, nearest: 9 } : slot
        ),
      }),
    });
    const reader = createBoardReader({ game, save, log });
    const { board } = await reader.read();
    expect(board.positions[0]).toMatchObject({ sushi: 9 });
    expect(lines[0]).toContain(
      "does not show the Board the game has - r0c0 T9/T3"
    );
  });

  test("a Slot the screen cannot read is known all the same", async () => {
    const { game, save, log } = start({
      shows: (read) => ({
        ...read,
        slots: read.slots.map((slot, i) =>
          i === 0 ? { ...slot, value: null, bright: 400 } : slot
        ),
      }),
    });
    const { board, unreadable } = await createBoardReader({
      game,
      save,
      log,
    }).read();
    expect(board.positions[0]).toMatchObject({ sushi: 3 });
    expect(unreadable).toEqual([]);
  });

  test("a read tells a Plate that changed, not only a sushi", async () => {
    const { game, save, log, live } = start();
    const reader = createBoardReader({ game, save, log });
    const first = await reader.read();
    live.sushi[1]![14] = 1;
    const next = await reader.read({
      until: { previous: first.read, watch: [14], timeoutMs: 50 },
    });
    expect(next.read.timedOut).toBe(false);
    expect(next.board.positions[14]).toMatchObject({ plate: 1 });
  });
});

describe("clicks the game says it did not take", () => {
  test("a tab", async () => {
    const { game, live, input } = start({ loses: [1] });
    expect(await switchTab(game, "upgrade")).toBe(true);
    expect(live.tab).toBe("upgrade");
    expect(input).toHaveLength(2);
  });

  test("the glove", async () => {
    const { game, live, input, log } = start({
      upgrades: { 42: 1 },
      loses: [1],
    });
    live.isMoveOn = true;
    expect(await readMove(game)).toBe("on");
    expect(await turnMoveOff(game, log)).toBe(true);
    expect(live.isMoveOn).toBe(false);
    expect(input).toHaveLength(2);
  });

  test("Tier Vision", async () => {
    const { game, live, input, log } = start({ loses: [1] });
    live.isTierVisionOn = false;
    expect(await turnTierVisionOn(game, log)).toBe(true);
    expect(live.isTierVisionOn).toBe(true);
    expect(input).toHaveLength(2);
  });

  test("a Fire", async () => {
    const { game, live, input, log } = start({
      upgrades: { 27: 1 },
      fires: [0, 0],
      loses: [1],
    });
    const { fires, isTold } = await readFires(game);
    expect(isTold).toBe(true);
    const want = fires.map((fire, c) => (c < 2 ? 1 : fire));
    expect(await setFires(game, fires, want, [0, 1], log, [], isTold)).toEqual(
      want
    );
    expect(live.sushi[3]).toEqual(want);
    expect(input).toHaveLength(3);
  });

  test("the fuel bar", async () => {
    const { game, live } = start({ highestTierEver: 9, loses: [2] });
    expect(await readFuelBar(game)).toBe(1);
    expect(await setFuelBar(game, 1, 6, 9)).toEqual({
      shown: 6,
      rounds: [5, 1],
    });
    expect(live.sushi[4]![4]).toBe(5);
  });
});

describe("numbers", () => {
  test("are the game's own, not the rounded ones on screen", async () => {
    const { game } = start({ fuel: 1234.5, bucks: 7.743472e32 });
    expect(await readFuel(game)).toMatchObject({ fuel: 1234.5, step: 0 });
    expect(await readBucks(game)).toMatchObject({ bucks: 7.743472e32 });
  });

  test("are read off the screen when the game does not tell", async () => {
    const { game } = start({ fuel: 1234.5, tells: false });
    expect(await readFuel(game)).toEqual({ fuel: 1234, step: 1, text: "1234" });
  });
});

describe("the shop", () => {
  const upgrades = Object.fromEntries(
    Array.from({ length: 12 }, (_, p) => [idAt(p), 1])
  );
  const buys = [{ position: 12, id: idAt(12) }];

  test("goes to the row, buys it once and reads the level", async () => {
    const { mode, live, input, lines } = start({ upgrades, bucks: 1e9 });
    await mode("upgrade", { buys });
    expect(live.sushi[2]![idAt(12)]).toBe(1);
    expect(live.tab).toBe("sushi");
    // The tab, the scrollbar, UPGRADE and the tab back.
    expect(clicksOf(input)).toHaveLength(4);
    expect(lines.at(-1)).toContain("1 purchase of 1 listed level");
  });

  test("sends a lost purchase again, but buys one level", async () => {
    const { mode, live, input } = start({ upgrades, bucks: 1e9, loses: [3] });
    await mode("upgrade", { buys });
    expect(live.sushi[2]![idAt(12)]).toBe(1);
    expect(clicksOf(input)).toHaveLength(5);
  });

  test("clicks no row the character's Research locks", async () => {
    const { mode, live, lines } = start({ upgrades, bucks: 1e9, research: 5 });
    await mode("upgrade", { buys });
    expect(live.sushi[2]![idAt(12)]).toBe(0);
    expect(lines.join("\n")).toContain("needs Research");
  });

  test("turns doubler mode off before it buys", async () => {
    const { mode, live, input } = start({
      upgrades,
      bucks: 1e9,
      after: (n, station) => {
        // It was left on: it shows once the tab does.
        station.isDoublerOn = n === 1 || (n > 1 && station.isDoublerOn);
      },
    });
    await mode("upgrade", { buys });
    expect(input[1]).toBe(`click ${DOUBLER_BUTTON.x},${DOUBLER_BUTTON.y}`);
    expect(live.isDoublerOn).toBe(false);
    expect(live.sushi[2]![idAt(12)]).toBe(1);
  });
});

describe("Auto by the game's own state", () => {
  const cycle = async (
    options: Partial<StationSimOptions>,
    settings: SushiSettings = {}
  ) => {
    const sim = start(options);
    const memory: AutoMemory = {
      ...createAutoMemory(),
      // Counted from what a Save said: the game's own numbers win.
      fuel: { fuel: 0, at: Date.now() },
      cookTier: { tier: 5, at: Date.now() },
      bucks: { bucks: 3, at: Date.now() },
    };
    const { summary } = await runAutoCycle({
      game: sim.game,
      save: sim.save,
      token: sim.token,
      log: (_, msg) => void sim.lines.push(msg),
      memory,
      frozen: createFrozenState(),
      overlay: createUpgradeOverlay(),
      settings,
    });
    return { ...sim, summary, text: sim.lines.join("\n") };
  };

  test("cooks on the game's fuel, a lost Cook too, and parks", async () => {
    const { summary, live, text } = await cycle(
      { upgrades: { 43: 1 }, fuel: 1e6, cookTier: 2, loses: [2] },
      {
        letAutoBuyUpgrades: false,
        letAutoUseShakers: false,
        letAutoSetFires: false,
        letScriptPickCookTier: false,
      }
    );
    expect(summary.result).toBe("done");
    expect(summary.cookTier).toBe(2);
    expect(summary.cooks).toBeGreaterThan(5);
    expect(1e6 - live.sushi[4]![0]!).toBeCloseTo(summary.cooks * fuelCost(2));
    expect(text).toContain("the game has 1.00e+6");
    expect(text).not.toMatch(/screen shows|disagree/);
  }, 30_000);

  test("does all it may on the game's word alone", async () => {
    const { summary, live, text } = await cycle({
      rows: ["3 3h 2 2 1 1 . . . . . . . . ."],
      upgrades: {
        ...Object.fromEntries(
          Array.from({ length: 18 }, (_, p) => [idAt(p), 1])
        ),
        43: 1,
        42: 1,
        27: 1,
        17: 1,
        18: 1,
        19: 1,
      },
      fires: Array.from({ length: 15 }, () => 0),
      fuel: 200,
      cookTier: 1,
      bucks: 600,
      shakers: [3, 3, 3],
    });
    expect(summary.result).toBe("done");
    expect(summary.upgradesBought.length).toBeGreaterThan(0);
    expect(summary.fireChanges.length).toBeGreaterThan(0);
    for (const { column, to } of summary.fireChanges) {
      expect(live.sushi[3]![column]).toBe(to);
    }
    expect(summary.shakersUsed.map(({ shaker }) => shaker)).toContain(
      "saffron"
    );
    expect(live.sushi[4]![7]).toBe(2);
    expect(live.isMoveOn).toBe(false);
    expect(live.tab).toBe("sushi");
    expect(text).not.toMatch(/screen shows|disagree/);
  }, 30_000);

  test("moves a Hot Slot under a green Fire, a lost move too", async () => {
    // Column 1 alone is green, and the Hot Plate is at the end of the row.
    const { live, input, lines, mode } = start({
      rows: ["3 2 1 . . . . . . . . . . . .h"],
      upgrades: { 43: 1, 42: 1 },
      fires: [1, ...Array.from({ length: 14 }, () => 0)],
      loses: [2],
    });
    await mode("park", { settings: { letAutoSetFires: false } });
    expect(live.sushi[1]![0]).toBe(1);
    expect(live.sushi[1]![14]).toBe(0);
    expect(live.isMoveOn).toBe(false);
    expect(lines.join("\n")).toContain("MOVE off");
    expect(input.filter((i) => i.startsWith("drag")).length).toBeGreaterThan(1);
  }, 30_000);

  test("takes the Knowledge levels the game has pending", async () => {
    const { game, live, token, log } = start();
    live.sushi[6]![0] = 1e6;
    const { taken, backOnSushi } = await takeKnowledgeLevels({
      game,
      token,
      log,
      pending: [{ tier: 1, levels: 3 }],
    });
    expect(taken).toEqual([{ tier: 1, levels: 3 }]);
    expect(backOnSushi).toBe(true);
  });
});
