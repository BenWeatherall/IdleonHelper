// The station by the game's own state (ADR 0123), on a station that plays by
// the game's rules.

import { describe, expect, test } from "bun:test";
import { upgLvReq } from "@/parsers/sushi-station-formulas";
import { fuelCost } from "@/shared/sushi/optimizer";
import { createUpgradeOverlay } from "@/shared/sushi/overlay";
import { idAt, SHOP_ROWS } from "@/shared/sushi/upgrades";
import type { SushiSettings } from "@/types/scripts";
import { bindSave } from "../../../save/run-save";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { createBoardReader } from "./board-reader";
import { readBucks } from "./bucks-text";
import { type CookMemory, createCookMemory, runCookRound } from "./cook";
import { readFires, setFires } from "./fires";
import { readFuelBar, setFuelBar } from "./fuel-bar";
import { readFuel } from "./fuel-text";
import { takeKnowledgeLevels } from "./knowledge-tab";
import { runOrganize } from "./organize";
import { DOUBLER_BUTTON } from "./shop";
import { readMove, switchTab, turnMoveOff, turnTierVisionOn } from "./station";
import {
  createStationSim,
  type StationSimOptions,
} from "./testing/live-station-sim";
import { runUpgrade } from "./upgrade";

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
  /** With memories of its own, so no test sees what another one left. */
  const run = {
    game: sim.game,
    save,
    token,
    log,
    overlay: createUpgradeOverlay(),
    memory: createCookMemory(),
    settings: {} as SushiSettings,
    pause: async () => {},
  };
  return { ...sim, lines, log, token, save, run };
};

const clicksOf = (input: readonly string[]) =>
  input.filter((i) => i.startsWith("click"));

const dragsOf = (input: readonly string[]) =>
  input.filter((i) => i.startsWith("drag"));

describe("the station by the game's own state", () => {
  test("Merges go by the game's Board, not the Save's", async () => {
    const { run, input, live, lines } = start({ upgrades: { 43: 1 } });
    const { merges, cooks } = await runCookRound(run);
    expect(cooks).toBe(0);
    expect(merges).toBe(3);
    expect(live.sushi[0]!.filter((t) => t >= 0).sort()).toEqual([1, 2, 3]);
    expect(dragsOf(input)).toHaveLength(3);
    expect(lines.join("\n")).not.toContain("screen and Save disagree");
  });

  test("a drag the game did not take is sent again", async () => {
    const { run, input, live } = start({
      upgrades: { 43: 1 },
      losesDrags: [2],
    });
    await runCookRound(run);
    expect(live.sushi[0]!.filter((t) => t >= 0).sort()).toEqual([1, 2, 3]);
    const drags = dragsOf(input);
    expect(drags).toHaveLength(4);
    expect(drags[1]).toBe(drags[2]!);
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
  const levels = (live: { sushi: readonly (readonly number[])[] }) =>
    live.sushi[2]!.reduce((sum, level) => sum + level, 0);

  test("buys on the game's bucks, a level for each click, and goes back", async () => {
    const { run, live, lines } = start({ upgrades, bucks: 1e5 });
    const before = levels(live);
    const { purchases } = await runUpgrade(run);
    expect(purchases).toBeGreaterThan(0);
    expect(levels(live) - before).toBe(purchases);
    expect(live.tab).toBe("sushi");
    expect(lines.join("\n")).toContain("bucks — the game has 100000");
  });

  test("sends a lost purchase again, but buys no level twice", async () => {
    const whole = start({ upgrades, bucks: 1e5 });
    const { purchases } = await runUpgrade(whole.run);
    // The tab and the scrollbar come before the first purchase.
    const first = whole.input.length - purchases;
    const lossy = start({ upgrades, bucks: 1e5, loses: [first] });
    const before = levels(lossy.live);
    const again = await runUpgrade(lossy.run);
    expect(again.purchases).toBe(purchases);
    expect(levels(lossy.live) - before).toBe(purchases);
    expect(clicksOf(lossy.input).length).toBeGreaterThan(
      clicksOf(whole.input).length
    );
  });

  test("clicks no row the character's Research locks", async () => {
    const { run, live, lines } = start({ upgrades, bucks: 1e9, research: 5 });
    const before = [...live.sushi[2]!];
    await runUpgrade(run);
    const locked = Array.from({ length: SHOP_ROWS }, (_, p) => p).filter(
      (p) => upgLvReq(p) > 5
    );
    expect(locked.length).toBeGreaterThan(0);
    for (const row of locked) {
      expect(live.sushi[2]![idAt(row)]).toBe(before[idAt(row)]!);
    }
    expect(lines.join("\n")).toContain("by the game's own level");
  });

  test("turns doubler mode off before it buys", async () => {
    const { run, live, input } = start({
      upgrades,
      bucks: 1e5,
      after: (n, station) => {
        // It was left on: it shows once the tab does.
        station.isDoublerOn = n === 1 || (n > 1 && station.isDoublerOn);
      },
    });
    await runUpgrade(run);
    expect(input[1]).toBe(`click ${DOUBLER_BUTTON.x},${DOUBLER_BUTTON.y}`);
    expect(live.isDoublerOn).toBe(false);
  });
});

describe("Cook and Organize by the game's own state", () => {
  test("cooks on the game's fuel, a lost Cook too", async () => {
    const sim = start({
      upgrades: { 43: 1 },
      fuel: 1e6,
      cookTier: 2,
      loses: [2],
    });
    const memory: CookMemory = {
      ...createCookMemory(),
      // Counted from what a Save said: the game's own numbers win.
      fuel: { fuel: 0, at: Date.now() },
      cookTier: { tier: 5, at: Date.now() },
    };
    const summary = await runCookRound({
      ...sim.run,
      memory,
      settings: { letScriptPickCookTier: false },
    });
    const text = sim.lines.join("\n");
    expect(summary.result).toBe("done");
    expect(summary.cookTier).toBe(2);
    expect(summary.cooks).toBeGreaterThan(5);
    expect(1e6 - sim.live.sushi[4]![0]!).toBeCloseTo(
      summary.cooks * fuelCost(2)
    );
    expect(text).toContain("the game has 1.00e+6");
    expect(text).not.toMatch(/screen shows|disagree/);
  }, 30_000);

  test("moves a Hot Slot under a green Fire, a lost move too", async () => {
    // Column 1 alone is green, and the Hot Plate is at the end of the row.
    const { live, input, lines, run } = start({
      rows: ["3 2 1 . . . . . . . . . . . .h"],
      upgrades: { 43: 1, 42: 1 },
      fires: [1, ...Array.from({ length: 14 }, () => 0)],
      loses: [2],
    });
    await runOrganize({ ...run, settings: { letAutoSetFires: false } });
    expect(live.sushi[1]![0]).toBe(1);
    expect(live.sushi[1]![14]).toBe(0);
    expect(live.isMoveOn).toBe(false);
    expect(lines.join("\n")).toContain("MOVE off");
    expect(dragsOf(input).length).toBeGreaterThan(1);
  }, 30_000);

  test("lays the Fires, and the game has them", async () => {
    const { live, run } = start({
      upgrades: { 43: 1, 27: 1 },
      fires: Array.from({ length: 15 }, () => 0),
      fuel: 200,
      loses: [1],
    });
    await runOrganize(run);
    expect(live.sushi[3]).toContain(1);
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
