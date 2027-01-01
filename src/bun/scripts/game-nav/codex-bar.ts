// The Codex in the bottom bar, and where its Quick Ref tab has the features that
// it opens from any map.

import type { Point, Sighting } from "../../game/game";
import type { TripDeps } from "./trip";

/** The buttons of the bottom bar. ATTACKS puts the attacks over CODEX while
 *  it is open. */
export const BOTTOM_BAR = {
  codex: { image: "ui/codex" },
  attacks: { image: "ui/attacks/attacks" },
} as const;
/** The third of the Codex' seven tabs; they stand still. */
export const QUICK_REF: Point = { x: 593, y: 132 };

/** The buttons of the Quick Ref tab, by the game's own numbers. */
export const QUICK_REF_BUTTON = {
  storage: 1,
  alchemy: 5,
  construction: 8,
} as const;
const COLUMNS = 5;
/** The middle of the box in which the game takes a click on a button. By its
 *  code: docs/game-data/whereabouts.md. */
export const quickRefPoint = (button: number): Point => ({
  x: 453 + 108 * (button % COLUMNS),
  y: 208 + 108 * Math.floor(button / COLUMNS),
});

/** Longer than a slow game takes to show a click (#292, #314). */
export const SHOWS = { timeoutMs: 3500 } as const;
/** Between the game saying that the Codex is open and the next input. A
 *  guess: how soon the game takes one was not measured. */
export const TAKES_CLICKS_MS = 300;

/** CODEX in the bottom bar, with the attacks closed that cover it; else the
 *  reason. */
export const findCodex = async (
  {
    game,
    log,
  }: Pick<TripDeps, "game"> & {
    log: (level: "info" | "warn", msg: string) => void;
  },
  seen: Record<keyof typeof BOTTOM_BAR, Sighting[]>
): Promise<Point | string> => {
  let [codex] = seen.codex;
  if (codex === undefined) {
    const [attacks] = seen.attacks;
    if (attacks === undefined) {
      return "neither CODEX nor ATTACKS is in view";
    }
    log("info", "close ATTACKS: it covers CODEX");
    await game.click(attacks.point);
    [codex] = await game.waitFor(BOTTOM_BAR.codex, SHOWS);
  }
  return (
    codex?.point ?? "CODEX did not come into view after a click on ATTACKS"
  );
};
