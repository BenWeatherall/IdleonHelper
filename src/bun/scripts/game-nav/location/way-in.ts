// What a part of the game gives to the one graph (ADR 0200): what it is called,
// how it is told that the character is there, and the edges that lead into it.
// An edge says itself where it starts from, so each is there for every trip.

import type { LiveWhereabouts } from "../../../game/game";
import type { Move } from "../../_shared/route/route";
import type { TripDeps } from "../trip";

/** What must hold right before a step. Attributes, not places: they never make
 *  two places out of one. */
export type Needs = {
  auto?: "off";
};

export type Step = Move<LiveWhereabouts> & { needs?: Needs };

/** What a map shows of its own. */
export type Shows = Partial<
  Pick<
    LiveWhereabouts,
    | "stationButton"
    | "mineheadButton"
    | "desk"
    | "banner"
    | "drone"
    | "farm"
    | "summoningTable"
    | "weeklyBoss"
    | "trader"
  >
>;

export type WayIn = {
  /** For the log. */
  name: string;
  isThere: (at: LiveWhereabouts) => boolean;
  /** "anywhere": by the bottom bar or the Codex. Else the map that it is on,
   *  and what that map shows after a teleport; only planned with. */
  from: "anywhere" | { map: number; shows: Shows };
  /** Its own edges only: what is open on the way there has its own. */
  steps: (deps: TripDeps) => readonly Step[];
  /** Asked before each move to it: throws `Barred` when there is no way in. */
  check?: (at: LiveWhereabouts) => void;
  /** Where on the map the character or the camera is, as far as a step asks. */
  spotOf?: (at: LiveWhereabouts) => string;
  /** The same, but finer: what a step that helped has changed. */
  progressOf?: (at: LiveWhereabouts) => string;
};

/** There is no way in, and none is to be tried. */
export class Barred extends Error {}
