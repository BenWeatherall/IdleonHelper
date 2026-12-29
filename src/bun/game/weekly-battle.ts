// The Weekly Battle, asked of the game itself (ADR 0080). Read over the debug
// port, and only read: see debug-port.ts. What each field is, and where the
// numbers come from: docs/game-data/weekly-battle.md.

import type { LiveWeeklyBattle, Point } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
const WEEKLY_BATTLE = 52;
/** The menu of the attacks may stay open below it. */
const MENUS_BELOW: readonly number[] = [0, 6];
/** The middle of the buttons from the panel's left edge, which moves to the
 *  side for the trophy shop; in the game's own pixels. */
const CHOICE = { x: 338, y: 305, apart: 61 } as const;
const SKIP: Point = { x: 362, y: 101 };
/** What a character is judged by that only the one in play can show: its HP,
 *  MP, accuracy, defence, speed, quests and damage. */
const NEEDS_CHARACTER: readonly number[] = [10, 11, 12, 13, 14, 16, 22];
const KINDS = ["attack", "buff", "misc"] as const;
/** Skill levels by the task that looks at them: places in the character's
 *  list of levels. */
const LEVELS =
  "{ 0: 1, 1: 4, 2: 3, 3: 9, 4: 5, 5: 6, 6: 7, 7: 10, 8: 12, 9: 14, 18: 0, 24: 8 }";
/** The maps whose kills a task counts the digits of. */
const KILLS = "{ 17: 53, 19: 1, 20: 116, 21: 205, 23: 158 }";

/** The game's own fields; null for one that is not there. */
export type RawWeeklyBattle = {
  menuType: number | null;
  menuType2: number | null;
  isShown: number | null;
  left: number | null;
  isSliding: number | null;
  isShopSliding: number | null;
  /** The turn as the panel shows it, and as the game counts it. */
  shownTurn: number | null;
  turn: number | null;
  damage: number | null;
  beaten: number | null;
  best: number | null;
  trophies: number | null;
  isResetUsed: number | null;
  characters: number | null;
  playing: number | null;
  task: number | null;
  /** The three choices of this turn, and the kind of each. */
  choices: number[] | null;
  kinds: number[] | null;
  /** The battle's own counts, by the game's one-letter names. */
  counts: Record<string, number> | null;
  /** This week's boss, and what the planner needs of the battle. */
  boss: string | null;
  bossHealth: number | null;
  bossGrowth: number | null;
  /** Finished Equinox clouds that give a trophy more. */
  clouds: number | null;
  actions:
    | { exponent: number; factor: number; adds: string; kind: number }[]
    | null;
  allChoices: number[][] | null;
  /** What each character brings to its turn, from 0 to 1. */
  powers: number[] | null;
};

export const READ_WEEKLY_BATTLE = `function () {
  const all = this.engine.gameAttributes.h;
  const number = (read) => {
    try {
      const value = Number(read());
      return Number.isFinite(value) ? value : null;
    } catch (error) {
      return null;
    }
  };
  const numbers = (read) => {
    try {
      const values = Array.from(read(), Number);
      return values.length > 0 && values.every(Number.isFinite) ? values : null;
    } catch (error) {
      return null;
    }
  };
  const script = () => all.PixelHelperActor[24].behaviors.cache.h.ActorEvents_623.script;
  const turn = number(() => all.OptionsListAccount[185]);
  const choices = numbers(() => script()._GenINFO[46][turn].slice(0, 3));
  const orNull = (read) => {
    try {
      return read();
    } catch (error) {
      return null;
    }
  };
  const bossOf = () => {
    const bosses = all.CustomLists.h.WeeklyBOSS;
    return bosses[Math.max(0, Math.min(bosses.length - 1, Math.floor(Number(script()._GenINFO[37]) / 1000 * bosses.length)))];
  };
  const levels = ${LEVELS};
  const kills = ${KILLS};
  const digits = (count) => Math.ceil(Math.log(Math.max(count, 1)) / 2.30259);
  const powerOf = (name, place) => {
    const task = Number(script()._GenINFO[38][place]);
    const held = all.PlayerDATABASE.h[name].h;
    const has = task in levels
      ? Number(held.Lv0[levels[task]])
      : digits(Number(all.CustomLists.h.MapDetails[kills[task]][0][0]) - Number(held.KillsLeft2Advance[kills[task]][0]));
    return Math.max(0, has / Math.max(1, has + Number(all.CustomLists.h.WeeklyTASK[task][1])));
  };
  const countsOf = () => {
    try {
      const held = all.WeeklyBoss.h;
      return Object.fromEntries(
        Object.keys(held)
          .filter((name) => name.length === 1)
          .sort()
          .map((name) => [name, Number(held[name])])
      );
    } catch (error) {
      return null;
    }
  };
  return {
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    isShown: number(() => script()._UIinventory14On[10]),
    left: number(() => script()._GenINFO[29]),
    isSliding: number(() => script()._GenINFO[33]),
    isShopSliding: number(() => script()._GenINFO[40]),
    shownTurn: number(() => script()._GenINFO[28]),
    turn,
    damage: number(() => all.OptionsListAccount[186]),
    beaten: number(() => all.OptionsListAccount[187]),
    best: number(() => all.OptionsListAccount[189]),
    trophies: number(() => all.OptionsListAccount[188]),
    isResetUsed: number(() => all.OptionsListAccount[190]),
    characters: number(() => all.GetPlayersUsernames.length),
    playing: number(() => all.GetPlayersUsernames.indexOf(all.UserInfo[0])),
    task: number(() => script()._GenINFO[38][turn]),
    choices,
    kinds: numbers(() => choices.map((choice) => all.CustomLists.h.WeeklyACTION[choice][4])),
    counts: countsOf(),
    boss: orNull(() => String(bossOf()[0])),
    bossHealth: number(() => bossOf()[4]),
    bossGrowth: number(() => bossOf()[5]),
    clouds: number(() => [1, 11].filter((cloud) => Number(all.WeeklyBoss.h["d_" + cloud]) === -1).length),
    actions: orNull(() => all.CustomLists.h.WeeklyACTION.map((action) => ({
      exponent: Number(action[1]),
      factor: Number(action[2]),
      adds: String(action[3]),
      kind: Number(action[4]),
    }))),
    allChoices: orNull(() => all.GetPlayersUsernames.map((name, place) => Array.from(script()._GenINFO[46][place].slice(0, 3), Number))),
    powers: numbers(() => all.GetPlayersUsernames.map(powerOf)),
  };
}`;

const hasAll = (values: readonly (number | null)[]): boolean =>
  values.every((value) => value !== null);

/** The battle for the planner; null when a part of it cannot be read. A task
 *  that goes by the carry capacity cannot: only the game itself adds it up. */
const rulesOf = (raw: RawWeeklyBattle): LiveWeeklyBattle["rules"] => {
  const { turn, damage, beaten, best, trophies, counts, characters } = raw;
  const { bossHealth, bossGrowth, actions, allChoices, powers, clouds } = raw;
  if (
    turn === null ||
    damage === null ||
    beaten === null ||
    best === null ||
    trophies === null ||
    counts === null ||
    characters === null ||
    bossHealth === null ||
    bossGrowth === null ||
    clouds === null ||
    actions === null ||
    allChoices === null ||
    powers === null ||
    allChoices.length !== characters ||
    powers.length !== characters ||
    allChoices.some(
      (row) => row.length !== 3 || row.some((choice) => !actions[choice])
    ) ||
    actions.some(
      ({ exponent, factor, kind }) =>
        !hasAll([exponent, factor, kind]) || KINDS[kind] === undefined
    )
  ) {
    return null;
  }
  return {
    setup: {
      boss: { health: bossHealth, growth: bossGrowth },
      actions: actions.map(({ kind, ...rest }) => ({
        ...rest,
        kind: KINDS[kind]!,
      })),
      choices: allChoices,
      powers,
      moreTrophies: clouds,
    },
    state: { turn, damage, beaten, best, trophies, counts },
  };
};

/** What the fields say; null when one of them is not there, as it is while the
 *  game loads a map. */
export const weeklyBattleOf = (
  raw: RawWeeklyBattle
): LiveWeeklyBattle | null => {
  const { menuType, menuType2, isShown, left, isSliding, isShopSliding } = raw;
  const { shownTurn, turn, damage, beaten, trophies, isResetUsed } = raw;
  const { characters, playing, task, choices, kinds, counts } = raw;
  if (
    menuType === null ||
    menuType2 === null ||
    isShown === null ||
    left === null ||
    isSliding === null ||
    isShopSliding === null ||
    shownTurn === null ||
    turn === null ||
    damage === null ||
    beaten === null ||
    trophies === null ||
    isResetUsed === null ||
    characters === null ||
    characters < 1 ||
    playing === null ||
    counts === null
  ) {
    return null;
  }
  const isOver = turn >= characters;
  if (
    !isOver &&
    (task === null || choices?.length !== 3 || kinds?.length !== 3)
  ) {
    return null;
  }
  const at = (row: number): Point => ({
    x: Math.round(left + CHOICE.x),
    y: CHOICE.y + CHOICE.apart * row + TITLE_BAR,
  });
  return {
    isOpen:
      isShown === 1 &&
      menuType2 === WEEKLY_BATTLE &&
      MENUS_BELOW.includes(menuType),
    takesClicks: isSliding === 0 && isShopSliding === 0 && shownTurn === turn,
    characters,
    turn,
    isOver,
    isNew:
      turn === 0 &&
      damage === 0 &&
      beaten === 0 &&
      Object.values(counts).every((count) => count === 0),
    needsCharacter:
      !isOver && NEEDS_CHARACTER.includes(task!) && playing !== turn,
    choices: isOver
      ? []
      : choices!.map((_, row) => ({
          kind: KINDS[kinds![row]!] ?? "misc",
          isBlocked:
            (kinds![row] === 0 && (counts.f ?? 0) >= 1) ||
            (kinds![row] === 1 && (counts.h ?? 0) >= 1),
          at: at(row),
        })),
    skipAt: { x: Math.round(left + SKIP.x), y: SKIP.y + TITLE_BAR },
    reset: { isUsed: isResetUsed !== 0, at: at(0) },
    beaten,
    trophies,
    boss: raw.boss?.replaceAll("_", " ") ?? null,
    rules: rulesOf(raw),
    marks: JSON.stringify([turn, damage, beaten, trophies, counts]),
  };
};
