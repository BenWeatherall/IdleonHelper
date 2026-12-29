// The matches on a stand-in that takes clicks as the game's code does.

import { describe, expect, test } from "bun:test";
import type { Game, LiveSummoning, Point } from "../../../game/game";
import {
  type EndlessDeps,
  playEndlessByData,
  playOneByData,
} from "./match-by-data";
import { BEGIN_MATCH, INFINITY_ICON } from "./summoning-constants";

class Stopped extends Error {}

const TITLE_BAR = 32;

type Options = {
  screen?: LiveSummoning["screen"];
  opponent?: number;
  state?: number;
  tries?: number;
  hasEndless?: boolean;
  /** How each match ends; the Run is stopped when they are used up. */
  ends?: ("won" | "lost")[];
  /** Clicks, counted from 1, that the game does not take. */
  loses?: number[];
  /** Where the buttons are seen from their place; null when they are not. */
  seenOff?: Point | null;
  /** The game stops answering at this time. */
  silentFrom?: number;
  /** The user closes Summoning at this time. */
  closedAt?: number;
  openWorks?: boolean;
  /** The character stands left of the table: the opponents stay open. */
  isLeft?: boolean;
};

const createSim = (options: Options = {}) => {
  let t = 0;
  let screen = options.screen === undefined ? "opponents" : options.screen;
  let opponent = options.opponent ?? -1;
  let state = options.state ?? -1;
  let tries = options.tries ?? 3;
  let wins = 101;
  let hits = 0;
  let isClosed = false;
  const ends = [...(options.ends ?? [])];
  let end: "won" | "lost" = ends.shift() ?? "won";
  let sent = 0;
  const later: { at: number; run: () => void }[] = [];
  const log: string[] = [];
  const outside: Point[] = [];

  const settle = () => {
    for (const one of later.filter(({ at }) => at <= t)) {
      later.splice(later.indexOf(one), 1);
      one.run();
    }
    if (options.closedAt !== undefined && t >= options.closedAt && !isClosed) {
      isClosed = true;
      screen = null;
      state = -1;
    }
  };
  const pass = (ms: number) => {
    t += ms;
    settle();
    if (t > 600_000) {
      throw new Error("the Run did not end");
    }
  };

  /** The game's own rules (N.js), in its 960x540. */
  const take = (at: Point) => {
    const x = at.x;
    const y = at.y - TITLE_BAR;
    const isIn = (l: number, r: number, a: number, b: number) =>
      x > l && x < r && y > a && y < b;
    if (screen === "opponents") {
      if (isIn(795, 855, 0, 33) || !isIn(222, 821, 0, 291)) {
        screen = null;
      } else if (isIn(660, 800, 11, 46) && options.hasEndless !== false) {
        if (opponent === 9) {
          screen = "board";
          state = -1;
          tries = Math.min(3, tries);
          log.push("board");
        } else {
          opponent = 9;
        }
      } else {
        opponent = -1;
      }
      return;
    }
    if (screen !== "board") {
      return;
    }
    if ((state < 2 || state === 6) && isIn(880, 950, 0, 25)) {
      screen = null;
      state = -1;
      log.push("closed");
      return;
    }
    if (state > 2) {
      if (state >= 6) {
        screen = "opponents";
        opponent = -1;
        state = -0.9;
        log.push("back");
        if (!options.isLeft) {
          // The town's own code, in the same moment (N.js, seen live).
          screen = null;
          opponent = 9;
          state = -1;
        }
      } else if (state < 2.8) {
        state += 0.1;
        if (state >= 2.8) {
          state = 4;
          log.push("opened");
          later.push({
            at: t + 3400,
            run: () => {
              state = 6;
            },
          });
        }
      }
      return;
    }
    if (state === -1 && isIn(365, 489, 16, 48)) {
      if (tries < 1) {
        log.push("GEM SHOP");
        return;
      }
      tries--;
      state = 0;
      hits = 0;
      log.push("begun");
      return;
    }
    if (state === 0) {
      if (!isIn(0, 960, 20 + 29 * 2, 344 - 29 * 2)) {
        outside.push(at);
        return;
      }
      hits++;
      if (hits === 30) {
        log.push(end);
        if (end === "won") {
          state = 2;
          // Seen live: two back for the one that was taken.
          tries += 2;
          wins++;
          later.push({
            at: t + 5100,
            run: () => {
              state = 2.1;
            },
          });
        } else {
          state = 1;
          later.push({
            at: t + 3500,
            run: () => {
              state = -1;
            },
          });
        }
        end = ends.shift() ?? "won";
      }
    }
  };
  const click: Game["click"] = async (at) => {
    sent++;
    if (!options.loses?.includes(sent)) {
      take(at);
    }
    pass(20);
  };

  const off = options.seenOff === undefined ? { x: 0, y: 0 } : options.seenOff;
  const seenAt = (image: string): Point | null =>
    image === INFINITY_ICON && screen === "opponents"
      ? { x: 670, y: 60 }
      : image === BEGIN_MATCH && screen === "board" && state === -1
        ? { x: 420, y: 62 }
        : null;
  const deps: EndlessDeps = {
    game: {
      summoning: async () => {
        settle();
        if (options.silentFrom !== undefined && t >= options.silentFrom) {
          return null;
        }
        return {
          screen,
          opponent: opponent === -1 ? null : opponent,
          isEndless: opponent === 9,
          hasEndless: options.hasEndless !== false,
          endlessWins: wins,
          tries,
          phase:
            state === -1
              ? "ready"
              : state === 0
                ? "fight"
                : state === 1
                  ? "lost"
                  : state === 2
                    ? "won"
                    : state > 2 && state < 2.8
                      ? "chest"
                      : state >= 6
                        ? "done"
                        : "opening",
          health: { mine: 5, theirs: 5 },
          rows: { top: 110, bottom: 318 },
        };
      },
      waitFor: (async ({ image }: { image: string }) => {
        const at = seenAt(image);
        return at === null || off === null
          ? []
          : [{ point: { x: at.x + off.x, y: at.y + off.y }, score: 1 }];
      }) as unknown as Game["waitFor"],
      click,
      clickAll: async (points) => {
        for (const point of points) {
          await click(point);
        }
      },
    },
    wait: async (ms) => {
      pass(ms);
      if (wins === 101 + (options.ends?.length ?? 1) && screen !== "board") {
        throw new Stopped();
      }
    },
    now: () => t,
    open: async () => {
      log.push("open");
      if (options.openWorks !== false) {
        screen = "opponents";
        opponent = -1;
      }
    },
  };
  return { deps, log, outside, tries: () => tries, sent: () => sent };
};

const endless = async (options: Options) => {
  const sim = createSim(options);
  const error = await playEndlessByData(sim.deps).catch((e: Error) => e);
  return { ...sim, error: error as Error };
};

const MATCH = ["board", "begun", "won", "opened", "back"];

describe("Endless", () => {
  test.each([
    [true, [...MATCH, ...MATCH]],
    [false, [...MATCH, "open", ...MATCH]],
  ])(
    "plays one match after another; the game keeps its opponents open: %p",
    async (isLeft, played) => {
      const { error, log, tries, outside } = await endless({
        ends: ["won", "won"],
        isLeft,
      });
      expect(error).toBeInstanceOf(Stopped);
      expect(log).toEqual(played);
      expect(tries()).toBeGreaterThanOrEqual(3);
      expect(outside).toEqual([]);
    }
  );

  test("opens Summoning first when it is closed", async () => {
    const { error, log } = await endless({ screen: null });
    expect(error).toBeInstanceOf(Stopped);
    expect(log).toEqual(["open", ...MATCH]);
  });

  test("says when it does not open", async () => {
    const { error, sent } = await endless({ screen: null, openWorks: false });
    expect(error.message).toContain("did not open");
    expect(sent()).toBe(0);
  });

  test("stops after a loss, and begins no other match", async () => {
    const { error, log } = await endless({ ends: ["lost"] });
    expect(error.message).toContain("lost; 2 left");
    expect(log).toEqual(["board", "begun", "lost"]);
  });

  test("clicks nothing that opens the Gem Shop when no match is left", async () => {
    for (const screen of ["opponents", "board"] as const) {
      const { error, sent } = await endless({ screen, opponent: 9, tries: 0 });
      expect(error.message).toContain("No Summoning match left");
      expect(sent()).toBe(0);
    }
  });

  test("not unlocked: nothing is clicked", async () => {
    const { error, sent } = await endless({ hasEndless: false });
    expect(error.message).toContain("not unlocked");
    expect(sent()).toBe(0);
  });

  test.each([[[1]], [[2]], [[3]], [[1, 2]], [[34, 35, 36]]])(
    "gets through though the game loses clicks %p",
    async (loses) => {
      const { error, log, tries } = await endless({ loses });
      expect(error).toBeInstanceOf(Stopped);
      expect(log).toEqual(MATCH);
      expect(tries()).toBeGreaterThanOrEqual(3);
    }
  );

  test("a button that never takes a click gets three", async () => {
    const { error, sent } = await endless({
      loses: Array.from({ length: 20 }, (_, i) => i + 1),
    });
    expect(error.message).toContain("Endless did not open");
    expect(sent()).toBe(3);
  });

  test("leaves another opponent's board, and spends no match on it", async () => {
    const { error, log } = await endless({ screen: "board", opponent: 3 });
    expect(error).toBeInstanceOf(Stopped);
    expect(log).toEqual(["closed", "open", ...MATCH]);
  });

  test("leaves another opponent's match alone", async () => {
    const { error, sent } = await endless({
      screen: "board",
      opponent: 3,
      state: 0,
    });
    expect(error.message).toContain("another opponent");
    expect(sent()).toBe(0);
  });

  test("goes on from a match, and from a chest, that are there", async () => {
    const on = await endless({ screen: "board", opponent: 9, state: 0 });
    expect(on.log).toEqual(["won", "opened", "back"]);
    const chest = await endless({ screen: "board", opponent: 9, state: 2.1 });
    expect(chest.log.slice(0, 3)).toEqual(["opened", "back", "open"]);
  });

  test.each([
    [null, "not seen"],
    [{ x: 0, y: 200 }, "seen elsewhere"],
  ])("no click when the image disagrees: %p", async (seenOff, says) => {
    const { error, sent } = await endless({ seenOff });
    expect(error.message).toContain(says);
    expect(sent()).toBe(0);
  });

  test("stops when the user closes it, and does not open it again", async () => {
    const { error, log } = await endless({ closedAt: 300 });
    expect(error.message).toContain("closed");
    expect(log).not.toContain("open");
  });

  test("stops when the game no longer answers", async () => {
    const { error } = await endless({ silentFrom: 200 });
    expect(error.message).toContain("stopped telling");
  });
});

describe("one match", () => {
  const one = async (options: Options) => {
    const sim = createSim({ screen: "board", opponent: 3, ...options });
    const error = await playOneByData(sim.deps).then(
      () => null,
      (e: Error) => e
    );
    return { ...sim, error };
  };

  test("plays it, and leaves the chest", async () => {
    const { error, log } = await one({ ends: ["won", "won"] });
    expect(error).toBeNull();
    expect(log).toEqual(["begun", "won"]);
  });

  test("goes on with one that is on", async () => {
    const { error, log } = await one({ state: 0, ends: ["won", "won"] });
    expect(error).toBeNull();
    expect(log).toEqual(["won"]);
  });

  test("says that it was lost", async () => {
    const { error } = await one({ ends: ["lost"] });
    expect(error?.message).toContain("lost");
  });

  test("needs a board, and one that is not played yet", async () => {
    const none = await one({ screen: "opponents" });
    expect(none.error?.message).toContain("board first");
    expect(none.sent()).toBe(0);
    const over = await one({ state: 2.1 });
    expect(over.error?.message).toContain("over already");
    expect(over.sent()).toBe(0);
  });
});
