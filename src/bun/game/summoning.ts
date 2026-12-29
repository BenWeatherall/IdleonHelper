// Summoning, asked of the game itself (ADR 0080). Read over the debug port, and
// only read: see debug-port.ts. What each field is, and where the numbers come
// from: docs/game-data/summoning.md.

import type { LiveSummoning } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
const BOARD = 59;
const OPPONENTS = 61;
const NO_OPPONENT = -1;
const ENDLESS = 9;
/** A match there takes no try. */
const FREE_MAP = 216;
/** The part of the board that places units, in the game's own pixels: the rows
 *  that are shut at the top and the bottom are 29 high. */
const ROWS = { top: 20, bottom: 344, height: 29 } as const;

/** The game's own fields; null for one that is not there. */
export type RawSummoning = {
  map: number | null;
  menuType: number | null;
  menuType2: number | null;
  isBoardShown: number | null;
  isPanelShown: number | null;
  state: number | null;
  opponent: number | null;
  shutAbove: number | null;
  shutBelow: number | null;
  mine: number | null;
  theirs: number | null;
  tries: number | null;
  endlessLevel: number | null;
  endlessWins: number | null;
};

export const READ_SUMMONING = `function () {
  const all = this.engine.gameAttributes.h;
  const number = (read) => {
    try {
      const value = Number(read());
      return Number.isFinite(value) ? value : null;
    } catch (error) {
      return null;
    }
  };
  const script = () => all.PixelHelperActor[24].behaviors.cache.h.ActorEvents_623.script;
  return {
    map: number(() => all.CurrentMap),
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    isBoardShown: number(() => script()._UIinventory14On[63]),
    isPanelShown: number(() => script()._UIinventory14On[77]),
    state: number(() => script()._GenINFO[114]),
    opponent: number(() => script()._GenINFO[146]),
    shutAbove: number(() => script()._GenINFO[144][0]),
    shutBelow: number(() => script()._GenINFO[144][1]),
    mine: number(() => script()._GenINFO[123]),
    theirs: number(() => script()._GenINFO[125]),
    tries: number(() => all.Summon[3][0]),
    endlessLevel: number(() => all.Summon[0][70]),
    endlessWins: number(() => all.OptionsListAccount[319]),
  };
}`;

/** The game counts the state up in steps that are not whole. */
const phaseOf = (state: number): LiveSummoning["phase"] => {
  if (state === -1) {
    return "ready";
  }
  if (state === 0) {
    return "fight";
  }
  if (state === 1) {
    return "lost";
  }
  if (state === 2) {
    return "won";
  }
  if (state > 2 && state < 2.8) {
    return "chest";
  }
  return state >= 6 ? "done" : "opening";
};

/** What the fields say; null when one of them is not there, as it is while the
 *  game loads a map. */
export const summoningOf = (raw: RawSummoning): LiveSummoning | null => {
  const { map, menuType, menuType2, isBoardShown, isPanelShown } = raw;
  const { state, opponent, shutAbove, shutBelow, mine, theirs } = raw;
  const { tries, endlessLevel, endlessWins } = raw;
  if (
    map === null ||
    menuType === null ||
    menuType2 === null ||
    isBoardShown === null ||
    isPanelShown === null ||
    state === null ||
    opponent === null ||
    shutAbove === null ||
    shutBelow === null ||
    mine === null ||
    theirs === null ||
    tries === null ||
    endlessLevel === null ||
    endlessWins === null
  ) {
    return null;
  }
  const isOpen = (menu: number, isShown: number): boolean =>
    menuType === 0 && menuType2 === menu && isShown === 1;
  return {
    screen: isOpen(BOARD, isBoardShown)
      ? "board"
      : isOpen(OPPONENTS, isPanelShown)
        ? "opponents"
        : null,
    opponent: opponent === NO_OPPONENT ? null : opponent,
    isEndless: opponent === ENDLESS,
    hasEndless: endlessLevel >= 1,
    endlessWins,
    tries: map === FREE_MAP ? null : tries,
    phase: phaseOf(state),
    health: { mine, theirs },
    rows: {
      top: ROWS.top + ROWS.height * shutAbove + TITLE_BAR,
      bottom: ROWS.bottom - ROWS.height * shutBelow + TITLE_BAR,
    },
  };
};
