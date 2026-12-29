// The Research grid as the Script sees it (#365, #413): its squares, and the
// panel under it that the game shows while one is selected. All of it takes
// input only while neither the shapes nor the Posty Notes are open, as the
// screen opens.

import { COLUMNS, SQUARES } from "../../../../shared/research/tables";
import type { Game, Point, TextRead } from "../../../game/game";
import { headingText, squareLevelText } from "../../_shared/game-text";
import { readLive } from "./live";

/** A click here selects the square, or lets go of it when it is selected. */
export const squarePoint = (square: number): Point => ({
  x: 29 + 30 * (square % COLUMNS),
  y: 70 + 30 * Math.floor(square / COLUMNS),
});

/** Buys a level of the selected square at once, with no question. */
export const UPGRADE: Point = { x: 555, y: 461 };

const NAME = { x: 100, y: 425, width: 395 };
const LEVEL = { x: 510, y: 424, width: 90 };

/** A square's name as `readSquare` gives it, by the glyphs the font has. */
export const nameOnScreen = (square: number): string | null =>
  SQUARES.get(square)
    ?.name.replaceAll(" ", "")
    .replaceAll("0", "O")
    .replaceAll("j", "i") ?? null;

export type SelectedSquare = {
  /** As read; a letter that does not read is a "?". */
  name: string;
  level: number;
  maxLevel: number;
};

export type SquareRead = {
  /** null when no square is selected, or its level does not read. */
  selected: SelectedSquare | null;
  /** The Frame it was read on, by its pixels. */
  frame: TextRead["frame"];
};

/** The game and its picture say two things, as while it draws: no square's
 *  name, and not the word that none is selected. */
const UNCLEAR: SelectedSquare = { name: "", level: -1, maxLevel: -1 };

/** The selected square by the game's own word, when it tells, and by the
 *  panel. A panel that does not read has no say. */
export const readSquare = async (
  game: Pick<Game, "readText" | "research">
): Promise<SquareRead> => {
  const live = await readLive(game);
  const { selected: read, frame } = await readPanel(game);
  if (live === null) {
    return { selected: read, frame };
  }
  const { square } = live.screen;
  const name = square === null ? null : nameOnScreen(square);
  const level = square === null ? null : live.data.squares[square]?.level;
  if (name === null || level == null) {
    return { selected: read && UNCLEAR, frame };
  }
  const isSame = read === null || (read.name === name && read.level === level);
  return {
    selected: isSame
      ? {
          name,
          level,
          maxLevel: read?.maxLevel ?? SQUARES.get(square!)!.maxLevel,
        }
      : UNCLEAR,
    frame,
  };
};

const readPanel = async (game: Pick<Game, "readText">): Promise<SquareRead> => {
  const { text: name } = await game.readText(headingText(NAME));
  const { text, frame } = await game.readText(squareLevelText(LEVEL));
  const levels = /^\?(\d+)\/(\d+)$/.exec(text);
  return {
    selected:
      levels === null
        ? null
        : { name, level: Number(levels[1]), maxLevel: Number(levels[2]) },
    frame,
  };
};
