// The way to Construction from any map, planned by what the game says of
// itself (ADR 0123): CODEX, which takes the place of any open screen, Quick
// Ref, Construction. It needs no teleport, and the character stays where it is.

import type { LiveWhereabouts } from "../../game/game";
import { QUICK_REF_BUTTON, quickRefMoves } from "./quick-ref-moves";
import { followTrip, type TripDeps, type TripEnd } from "./trip";

const isThere = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "construction";
/** A screen that is not known may be the attacks over CODEX: the images tell
 *  that, so the trip leaves it to them. */
const isKnown = ({ screen }: LiveWhereabouts): boolean => screen !== null;

export const goToConstruction = async (deps: TripDeps): Promise<TripEnd> => {
  const start = await deps.game.whereabouts();
  if (start === null || !isKnown(start)) {
    return "cannot tell";
  }
  const placeOf = ({ screen }: LiveWhereabouts): string =>
    JSON.stringify(screen);
  return followTrip(deps, {
    isThere,
    isReady: ({ isChangingMap }) => !isChangingMap,
    moves: quickRefMoves(deps, {
      button: QUICK_REF_BUTTON.construction,
      name: "Construction",
      opens: { name: "construction", tab: "buildings" },
    }),
    placeOf,
    progressOf: placeOf,
    // Only from a screen that is not known, met on the way.
    onNoWay: () => {},
  }).then((end) => (end === "barred" ? "cannot tell" : end));
};
