// The battle on a stand-in that takes clicks as the game's code does.

import { describe, expect, test } from "bun:test";
import type { Game, LiveWeeklyBattle, Point } from "../../../game/game";
import {
  type RawWeeklyBattle,
  weeklyBattleOf,
} from "../../../game/weekly-battle";
import { playByData } from "./play-by-data";

const KINDS = [
  0, 1, 1, 2, 0, 1, 0, 0, 2, 0, 1, 0, 1, 1, 2, 0, 1, 2, 2, 0, 0, 1,
];
const TITLE_BAR = 32;

type Options = {
  /** The three choices of each character. */
  choices?: number[][];
  turn?: number;
  counts?: Record<string, number>;
  isResetUsed?: boolean;
  /** Clicks, counted from 1, that the game does not take. */
  loses?: number[];
  /** Clicks, counted from 1, that the game takes twice. */
  doubles?: number[];
  /** The panel is moved to the side, as for its shop. */
  left?: number;
  /** Until then the panel slides. */
  slidesFor?: number;
  seenOff?: Point | null;
  /** The game stops answering, or the panel is closed, after so many clicks. */
  silentAfter?: number;
  closedAfter?: number;
  task?: number;
};

const createSim = (options: Options = {}) => {
  let t = 0;
  let clicks = 0;
  const choices = options.choices ?? [
    [0, 1, 3],
    [2, 0, 5],
    [3, 5, 0],
  ];
  const characters = choices.length;
  const left = options.left ?? 275;
  let turn = options.turn ?? 0;
  let counts: Record<string, number> = { ...options.counts };
  let isResetUsed = options.isResetUsed ?? false;
  let damage = 0;
  const did: string[] = [];
  const add = (name: string, by = 1) => {
    counts[name] = (counts[name] ?? 0) + by;
  };
  const count = (name: string) => counts[name] ?? 0;
  const isBlocked = (choice: number) =>
    (KINDS[choice] === 0 && count("f") >= 1) ||
    (KINDS[choice] === 1 && count("h") >= 1);

  /** The game's own rules (N.js), in its 960x540. */
  const take = ({ x: atX, y: atY }: Point) => {
    const x = atX - left;
    const y = atY - TITLE_BAR;
    if (t < (options.slidesFor ?? 0)) {
      did.push("LOST TO THE SLIDE");
      return;
    }
    const isIn = (l: number, r: number, a: number, b: number) =>
      x > l && x < r && y > a && y < b;
    if (turn >= characters) {
      if (isIn(310, 366, 279, 328) && !isResetUsed) {
        isResetUsed = true;
        turn = 0;
        damage = 0;
        counts = {};
        did.push("reset");
      }
      return;
    }
    if (isIn(336, 389, 78, 124)) {
      if (choices[turn]!.every(isBlocked)) {
        turn++;
        did.push("skip");
      }
      return;
    }
    const row = [0, 1, 2].find((i) =>
      isIn(310, 366, 279 + 61 * i, 328 + 61 * i)
    );
    if (row === undefined || isBlocked(choices[turn]![row]!)) {
      return;
    }
    const choice = choices[turn]![row]!;
    const kind = KINDS[choice];
    did.push(`${turn}:${row + 1}`);
    counts.f = Math.max(0, count("f") - 1);
    counts.h = Math.max(0, count("h") - 1);
    damage += kind === 0 ? 100 : 0;
    if (choice === 7) {
      add("f");
    } else if (choice === 9) {
      add("f", 2);
    } else if (choice === 10) {
      add("h");
    } else if (choice === 18) {
      add("o");
    }
    let isRewound = true;
    if (choice === 15 && count("l") >= 3) {
      turn -= 2;
      counts.l = 0;
    } else if (choice === 16 && count("m") >= 3) {
      turn -= 2;
      counts.m = 0;
    } else if (choice === 17 && count("n") >= 2) {
      turn = -1;
      counts.n = -100;
    } else if (choice === 20 && count("p") >= 9) {
      turn = -1;
      counts.p = -100;
    } else if (choice === 21 && count("q") >= 9) {
      turn = -1;
      counts.q = -100;
    } else if (turn === characters - 1 && count("o") > 0.5) {
      turn--;
      add("o", -1);
    } else {
      isRewound = false;
    }
    if (!isRewound) {
      for (const name of [["l", "p"], ["m", "q"], ["n"]][kind!]!) {
        add(name);
      }
    }
    turn = Math.max(0, turn + 1);
  };

  const raw = (): RawWeeklyBattle => ({
    menuType: 0,
    menuType2: clicks >= (options.closedAfter ?? 1e9) ? 0 : 52,
    isShown: 1,
    left,
    isSliding: t < (options.slidesFor ?? 0) ? 1 : 0,
    isShopSliding: 0,
    shownTurn: turn,
    turn,
    damage,
    beaten: 0,
    trophies: 0,
    isResetUsed: isResetUsed ? 1 : 0,
    characters,
    playing: 0,
    task: options.task ?? 2,
    choices: choices[turn] ?? null,
    kinds: choices[turn]?.map((choice) => KINDS[choice]!) ?? null,
    counts,
  });
  const read = (): LiveWeeklyBattle | null =>
    clicks >= (options.silentAfter ?? 1e9) ? null : weeklyBattleOf(raw());

  const look = async () => {
    const at = read();
    const off =
      options.seenOff === undefined ? { x: 0, y: 0 } : options.seenOff;
    if (at === null || off === null) {
      return [];
    }
    const buttons = at.isOver
      ? at.reset.isUsed
        ? []
        : [at.reset.at]
      : at.choices.filter((one) => !one.isBlocked).map((one) => one.at);
    return buttons.map(({ x, y }) => ({
      point: { x: x + off.x, y: y + off.y },
      score: 1,
    }));
  };
  const game = {
    weeklyBattle: async () => {
      t += 5;
      return read();
    },
    look,
    waitFor: look,
    click: async (at: Point) => {
      clicks++;
      t += 20;
      if (!options.loses?.includes(clicks)) {
        take(at);
        if (options.doubles?.includes(clicks)) {
          take(at);
        }
      }
    },
  } as unknown as Game;
  return {
    did,
    clicks: () => clicks,
    deps: {
      game,
      wait: async (ms: number) => {
        t += ms;
      },
      now: () => t,
    },
  };
};

const play = async (steps: number[], options?: Options) => {
  const sim = createSim(options);
  const error = await playByData(sim.deps, steps).then(
    () => null,
    (e: Error) => e.message
  );
  return { did: sim.did, clicks: sim.clicks(), error };
};

describe("the Weekly Battle by the game's own state", () => {
  test("a new battle: each step in its turn", async () => {
    expect(await play([1, 2, 3])).toEqual({
      did: ["0:1", "1:2", "2:3"],
      clicks: 3,
      error: null,
    });
  });

  test("one that is over is reset first", async () => {
    const { did, error } = await play([2, 1, 3], { turn: 3, counts: { l: 3 } });
    expect(error).toBeNull();
    expect(did).toEqual(["reset", "0:2", "1:1", "2:3"]);
  });

  test("over with the reset used: nothing is sent", async () => {
    expect(await play([1], { turn: 3, isResetUsed: true })).toEqual({
      did: [],
      clicks: 0,
      error: null,
    });
  });

  test.each([
    ["at another character", { turn: 1, counts: { l: 1 } }],
    ["rewound to the first", { turn: 0, counts: { n: -100 } }],
  ])("begun already, %s: nothing is sent", async (_, options) => {
    const { clicks, error } = await play([1, 2, 3], options);
    expect(error).toContain("begun already");
    expect(clicks).toBe(0);
  });

  test("no steps, or a wrong one: nothing is sent", async () => {
    for (const steps of [[], [1, 4]]) {
      const { clicks, error } = await play(steps, { turn: 3 });
      expect(error).not.toBeNull();
      expect(clicks).toBe(0);
    }
  });

  test("lost clicks are sent again, and no pick is made twice", async () => {
    const { did, clicks, error } = await play([1, 2, 3], {
      turn: 3,
      loses: [1, 2, 4, 6],
    });
    expect(error).toBeNull();
    expect(did).toEqual(["reset", "0:1", "1:2", "2:3"]);
    expect(clicks).toBe(8);
  });

  test("a click that is lost three times stops it", async () => {
    const { clicks, error } = await play([1, 2, 3], { loses: [1, 2, 3, 4] });
    expect(error).toContain("did not take the click on choice 1");
    expect(clicks).toBe(3);
  });

  test("a click that counts twice stops it", async () => {
    const { did, error } = await play([1, 2, 3], { doubles: [1] });
    expect(error).toContain("the turn of character 3, not 2");
    expect(did).toEqual(["0:1", "1:1"]);
  });

  test("steps over after the last character are never clicked: that is the reset", async () => {
    const { did, error } = await play([1, 2, 3, 1, 1]);
    expect(error).toBeNull();
    expect(did).toEqual(["0:1", "1:2", "2:3"]);
  });

  test("fewer steps than characters", async () => {
    expect((await play([1])).did).toEqual(["0:1"]);
  });

  test("follows a rewind and an extra turn", async () => {
    const rewind = await play([1, 1, 1, 1, 2, 1], {
      choices: [
        [0, 1, 3],
        [0, 1, 3],
        [0, 1, 3],
        [15, 1, 3],
      ],
    });
    expect(rewind.error).toBeNull();
    expect(rewind.did).toEqual(["0:1", "1:1", "2:1", "3:1", "2:2", "3:1"]);
    const extra = await play([1, 2, 3], {
      choices: [
        [18, 1, 3],
        [0, 1, 3],
      ],
    });
    expect(extra.error).toBeNull();
    expect(extra.did).toEqual(["0:1", "1:2", "1:3"]);
  });

  test("a blocked choice stops it before the click", async () => {
    const { did, clicks, error } = await play([1, 1], {
      choices: [
        [7, 1, 3],
        [0, 1, 3],
      ],
    });
    expect(error).toContain("Choice 1 is blocked for character 2");
    expect(did).toEqual(["0:1"]);
    expect(clicks).toBe(1);
  });

  test("passes a turn on when all three are blocked", async () => {
    const { did, error } = await play([1, 1, 2], {
      choices: [
        [7, 1, 3],
        [10, 1, 3],
        [1, 2, 5],
        [1, 3, 5],
      ],
    });
    expect(error).toBeNull();
    expect(did).toEqual(["0:1", "1:1", "skip", "3:2"]);
  });

  test("the buttons are moved, and it waits for the slide", async () => {
    const { did, error } = await play([1, 2, 3], { left: 412, slidesFor: 550 });
    expect(error).toBeNull();
    expect(did).toEqual(["0:1", "1:2", "2:3"]);
  });

  test("no click when the button is not seen there", async () => {
    for (const [seenOff, says] of [
      [null, "not seen"],
      [{ x: 137, y: 0 }, "seen elsewhere"],
    ] as const) {
      const { clicks, error } = await play([1], { seenOff });
      expect(error).toContain(says);
      expect(clicks).toBe(0);
    }
  });

  test("a task that needs another character", async () => {
    const { did, error } = await play([1, 1], { task: 22 });
    expect(error).toContain("Only character 2 can pick now");
    expect(did).toEqual(["0:1"]);
  });

  test("stops when the panel is closed or the game says nothing more", async () => {
    expect((await play([1, 2], { closedAfter: 1 })).error).toContain(
      "not open"
    );
    expect((await play([1, 2], { silentAfter: 1 })).error).toContain("stopped");
  });
});
