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
/** Choices that lead somewhere else than to the next character. */
const REWIND_BY_ATTACKS = 15;
const REWIND_BY_BUFFS = 16;
const RESTART_BY_MISC = 17;
const EXTRA_TURN = 18;
const RESTART_BY_ATTACKS = 20;
const RESTART_BY_BUFFS = 21;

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
    trophies: number(() => all.OptionsListAccount[188]),
    isResetUsed: number(() => all.OptionsListAccount[190]),
    characters: number(() => all.GetPlayersUsernames.length),
    playing: number(() => all.GetPlayersUsernames.indexOf(all.UserInfo[0])),
    task: number(() => script()._GenINFO[38][turn]),
    choices,
    kinds: numbers(() => choices.map((choice) => all.CustomLists.h.WeeklyACTION[choice][4])),
    counts: countsOf(),
  };
}`;

/** The turn after a choice, by the game's own rules. */
const leadsTo = (
  choice: number,
  turn: number,
  characters: number,
  counts: Record<string, number>
): number => {
  const count = (name: string): number => counts[name] ?? 0;
  if (
    (choice === REWIND_BY_ATTACKS && count("l") >= 3) ||
    (choice === REWIND_BY_BUFFS && count("m") >= 3)
  ) {
    return Math.max(0, turn - 1);
  }
  if (
    (choice === RESTART_BY_MISC && count("n") >= 2) ||
    (choice === RESTART_BY_ATTACKS && count("p") >= 9) ||
    (choice === RESTART_BY_BUFFS && count("q") >= 9)
  ) {
    return 0;
  }
  const extra = count("o") + (choice === EXTRA_TURN ? 1 : 0);
  return turn === characters - 1 && extra > 0.5 ? turn : turn + 1;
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
      : choices!.map((choice, row) => ({
          kind: KINDS[kinds![row]!] ?? "misc",
          isBlocked:
            (kinds![row] === 0 && (counts.f ?? 0) >= 1) ||
            (kinds![row] === 1 && (counts.h ?? 0) >= 1),
          leadsTo: leadsTo(choice, turn, characters, counts),
          at: at(row),
        })),
    skipAt: { x: Math.round(left + SKIP.x), y: SKIP.y + TITLE_BAR },
    reset: { isUsed: isResetUsed !== 0, at: at(0) },
    beaten,
    trophies,
    marks: JSON.stringify([turn, damage, beaten, trophies, counts]),
  };
};
