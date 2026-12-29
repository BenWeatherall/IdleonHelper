// The battle on a stand-in that takes clicks as the game's code does.

import { describe, expect, test } from "bun:test";
import { planBattle } from "@/shared/weekly-battle/planner";
import {
  type BattleSetup,
  type Counts,
  isBlocked as isKindBlocked,
  pick,
} from "@/shared/weekly-battle/rules";
import { ACTIONS } from "@/shared/weekly-battle/testing/live-battle";
import type { WeeklyBattlePlan } from "@/types/scripts";
import type { Game, LiveWeeklyBattle, Point } from "../../../game/game";
import {
  type RawWeeklyBattle,
  weeklyBattleOf,
} from "../../../game/weekly-battle";
import { playByData } from "./play-by-data";

const KINDS = ACTIONS.map(({ kind }) => kind);
const NUMBERS = { attack: 0, buff: 1, misc: 2 } as const;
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
  boss?: { health: number; growth: number };
  /** Most difficulties beaten this week. */
  best?: number;
  /** The game does something else than the rules say. */
  dealsMore?: number;
  cannotPlan?: boolean;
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
  let counts: Counts = { ...options.counts };
  let isResetUsed = options.isResetUsed ?? false;
  let damage = 0;
  let beaten = 0;
  let best = options.best ?? 0;
  let trophies = 0;
  const did: string[] = [];
  const isBlocked = (choice: number) => isKindBlocked(KINDS[choice]!, counts);
  const setup: BattleSetup = {
    boss: options.boss ?? { health: 1000, growth: 2 },
    actions: ACTIONS,
    choices,
    powers: choices.map(() => 0.5),
    moreTrophies: 0,
  };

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
        beaten = 0;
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
    did.push(`${turn}:${row + 1}`);
    ({ turn, damage, beaten, best, trophies, counts } = pick(
      setup,
      { turn, damage, beaten, best, trophies, counts },
      row
    ));
    damage += options.dealsMore ?? 0;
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
    beaten,
    best,
    trophies,
    isResetUsed: isResetUsed ? 1 : 0,
    characters,
    playing: 0,
    task: options.task ?? 2,
    choices: choices[turn] ?? null,
    kinds: choices[turn]?.map((choice) => NUMBERS[KINDS[choice]!]) ?? null,
    counts,
    boss: "Some_Boss",
    bossHealth: setup.boss.health,
    bossGrowth: setup.boss.growth,
    clouds: 0,
    actions: ACTIONS.map(({ kind, ...rest }) => ({
      ...rest,
      kind: NUMBERS[kind],
    })),
    allChoices: choices,
    powers: options.cannotPlan ? null : [...setup.powers],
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

/** Plays the given choices, 1 to 3, in turn; without them, the best ones. */
const play = async (steps: number[] | null, options?: Options) => {
  const sim = createSim(options);
  const plans: WeeklyBattlePlan[] = [];
  const left = steps === null ? null : [...steps];
  const error = await playByData(sim.deps, {
    plan: async (setup, state) => {
      const best = planBattle(setup, state);
      return left === null
        ? best
        : { ...best, rows: left.splice(0).map((step) => step - 1) };
    },
    onPlan: (plan) => plans.push(plan),
  }).then(
    () => null,
    (e: Error) => e.message
  );
  return { did: sim.did, clicks: sim.clicks(), error, plans };
};
/** Nothing is left to win after a reset. */
const ALL_WON = { best: 5 };

describe("the Weekly Battle by the game's own state", () => {
  test("a new battle: each pick in its turn", async () => {
    const { did, clicks, error } = await play([1, 2, 3], ALL_WON);
    expect(error).toBeNull();
    expect(did).toEqual(["0:1", "1:2", "2:3"]);
    expect(clicks).toBe(3);
  });

  test("one that has begun is played on from where it is", async () => {
    const { did, error, plans } = await play([2, 3], {
      ...ALL_WON,
      turn: 1,
      counts: { l: 1, p: 1 },
    });
    expect(error).toBeNull();
    expect(did).toEqual(["1:2", "2:3"]);
    expect(plans[0]).toMatchObject({
      boss: "Some Boss",
      character: 2,
      characters: 3,
      isAfterReset: false,
      picks: [
        { character: 2, choice: 2, kind: "attack" },
        { character: 3, choice: 3, kind: "attack" },
      ],
    });
  });

  test("over: the reset, and a battle more, when that gives trophies", async () => {
    const { did, error, plans } = await play(null, {
      turn: 3,
      boss: { health: 1, growth: 1 },
    });
    expect(error).toBeNull();
    expect(did[0]).toBe("reset");
    expect(did).toHaveLength(4);
    expect(plans[0]?.isAfterReset).toBe(true);
    // Six trophies for the first difficulty, up to eight for the last.
    expect(plans[0]?.end).toEqual({ beaten: 5, trophies: 35 });
    expect(plans.at(-1)).toMatchObject({ trophies: 35, picks: [], end: null });
  });

  test("over with nothing more to win: the reset is kept", async () => {
    for (const options of [{ isResetUsed: true }, ALL_WON]) {
      const { did, clicks, error, plans } = await play(null, {
        turn: 3,
        ...options,
      });
      expect(error).toBeNull();
      expect(did).toEqual([]);
      expect(clicks).toBe(0);
      expect(plans).toHaveLength(1);
      expect(plans[0]?.end).toBeNull();
    }
  });

  test("lost clicks are sent again, and no pick is made twice", async () => {
    const { did, clicks, error } = await play([1, 2, 3], {
      ...ALL_WON,
      loses: [1, 3, 5],
    });
    expect(error).toBeNull();
    expect(did).toEqual(["0:1", "1:2", "2:3"]);
    expect(clicks).toBe(6);
  });

  test("a click that is lost three times stops it", async () => {
    const { clicks, error } = await play([1, 2, 3], { loses: [1, 2, 3, 4] });
    expect(error).toContain("did not take the click on choice 1");
    expect(clicks).toBe(3);
  });

  test("a click that counts twice stops it", async () => {
    const { did, error } = await play([1, 2, 3], { doubles: [1] });
    expect(error).toContain("not as the plan has it");
    expect(did).toEqual(["0:1", "1:1"]);
  });

  test("a pick that does something else than planned stops it", async () => {
    const { did, error } = await play([1, 2, 3], { dealsMore: 1 });
    expect(error).toContain("not as the plan has it");
    expect(did).toEqual(["0:1"]);
  });

  test("a battle that cannot be planned: nothing is sent", async () => {
    const { clicks, error } = await play(null, { cannotPlan: true });
    expect(error).toContain("against Some Boss cannot be worked out");
    expect(clicks).toBe(0);
  });

  test("a blocked choice stops it before the click", async () => {
    const { did, clicks, error } = await play([1, 1], {
      choices: [
        [7, 1, 3],
        [0, 1, 3],
      ],
    });
    expect(error).toContain("character 2 is blocked");
    expect(did).toEqual(["0:1"]);
    expect(clicks).toBe(1);
  });

  test("passes a turn on when all three are blocked", async () => {
    const { did, error, plans } = await play([1, 1, 2], {
      ...ALL_WON,
      choices: [
        [7, 1, 3],
        [10, 1, 3],
        [1, 2, 5],
        [1, 3, 5],
      ],
    });
    expect(error).toBeNull();
    expect(did).toEqual(["0:1", "1:1", "skip", "3:2"]);
    expect(plans[0]?.picks.map(({ character }) => character)).toEqual([
      1, 2, 4,
    ]);
  });

  test("the buttons are moved, and it waits for the slide", async () => {
    const { did, error } = await play([1, 2, 3], {
      ...ALL_WON,
      left: 412,
      slidesFor: 550,
    });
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
