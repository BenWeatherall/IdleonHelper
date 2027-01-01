// The machine inside a Game-node (ADR 0200): its tabs and switches, and the
// clicks that lead from one state of them to the next. Where it is, is read
// before each click and after it, so a lost click is sent again, and none is
// sent while the state cannot be told (docs/game-input.md).

import type { ClickOptions, Point } from "../../../game/game";
import type { ReachDeps } from "../reach-state";
import { followRoute, type Move } from "./route";

/** What holds inside it, such as `{ tab: "cogs", trash: "off" }`. A part that
 *  was not read, or is not there now, is left out. */
export type Parts = Record<string, string>;

/** The parts that are wanted, each as one value or as one of some. */
export type Goal<S extends Parts> = {
  readonly [K in keyof S]?: S[K] | readonly S[K][];
};

export type InnerMove<S extends Parts> = {
  /** For the log and the errors, such as "open the Cogs tab". */
  name: string;
  /** Whether it can be made from here. A part not read yet is left out. */
  from: (at: Partial<S>) => boolean;
  /** What it brings about. Only planned with and waited for, never believed. */
  leads: Partial<S>;
  /** Done all the same; else when all of `leads` holds. */
  isDone?: (at: Partial<S>) => boolean;
} & (
  | { click: Point; options?: ClickOptions }
  | {
      make: () => Promise<void>;
      /** It reads its own clicks back and sends them again: one try is all. */
      retriesItself?: true;
    }
);

export type Inside<S extends Parts> = {
  /** The parts of the goal, and those they depend on; null when they cannot be
   *  told now. It looks anew on each call. */
  read: (goal: Goal<S>) => Promise<Partial<S> | null>;
  moves: readonly InnerMove<S>[];
};

export type InnerEnd<S extends Parts> = {
  /** "unchanged": clicks did nothing. "unknown": the state cannot be told. "no
   *  way": nothing leads there from this state. */
  answer: "there" | "unchanged" | "unknown" | "no way";
  /** The first state that was read, and the last one. */
  first: Partial<S> | null;
  last: Partial<S> | null;
  /** Of the last move. */
  tries: number;
};

/** For what moves at the first look, such as a switch that slides. */
const SETTLES_MS = 1500;
/** Longer than a slow game takes to show a click (#292, #314). */
const SHOWS_MS = 3500;
const POLL_MS = 50;

const holds = <S extends Parts>(at: Partial<S>, goal: Goal<S>): boolean =>
  Object.entries(goal).every(([part, wanted]) =>
    [wanted].flat().includes(at[part])
  );

const placeOf = (at: Parts | Partial<Parts>): string =>
  JSON.stringify(Object.entries(at).toSorted(([a], [b]) => (a < b ? -1 : 1)));

/** Goes to a state inside the Game-node that is open. */
export const goInside = async <S extends Parts>(
  { game, wait, now }: ReachDeps,
  { read, moves }: Inside<S>,
  goal: Goal<S>
): Promise<InnerEnd<S>> => {
  let first: Partial<S> | null = null;
  let last: Partial<S> | null = null;
  let made = "";
  let tries = 0;
  const until = async (
    forMs: number,
    isSo: (at: Partial<S>) => boolean
  ): Promise<Partial<S> | null> => {
    for (const end = now() + forMs; ;) {
      // Asked before the read, so the last read is never an early one.
      const isLast = now() >= end;
      const at = await read(goal);
      if ((at !== null && isSo(at)) || isLast) {
        return at;
      }
      await wait(POLL_MS);
    }
  };
  const route = await followRoute<Partial<S>>({
    read: async () => {
      last = await until(SETTLES_MS, () => true);
      first ??= last;
      return last;
    },
    isThere: (at) => holds(at, goal),
    moves: moves.map((move): Move<Partial<S>> => {
      const { name, from, leads } = move;
      const isDone = move.isDone ?? ((at) => holds<S>(at, leads as Goal<S>));
      return {
        name,
        cost: (at) => (from(at) ? 1 : null),
        after: (at) => ({ ...at, ...leads }),
        tries: "make" in move && move.retriesItself ? 1 : undefined,
        make: async () => {
          tries = made === name ? tries + 1 : 1;
          made = name;
          if ("make" in move) {
            await move.make();
          } else {
            await game.click(move.click, move.options);
          }
          await until(SHOWS_MS, isDone);
        },
      };
    }),
    placeOf,
    progressOf: placeOf,
    onMove: () => {},
  });
  const answer =
    route.end === "stuck"
      ? "unchanged"
      : route.end === "cannot tell"
        ? "unknown"
        : route.end;
  return { answer, first, last, tries };
};

const words = (at: Parts | Partial<Parts> | null): string =>
  at === null ? "nothing known" : Object.values(at).join(", ");

/** The same, or the job ends with the step's name. The first state read. */
export const mustGoInside = async <S extends Parts>(
  deps: ReachDeps,
  inside: Inside<S>,
  step: string,
  goal: Goal<S>
): Promise<Partial<S>> => {
  const { answer, first, last, tries } = await goInside(deps, inside, goal);
  if (answer === "there") {
    return first!;
  }
  const sent = `${tries} click${tries === 1 ? "" : "s"}`;
  throw new Error(
    answer === "unchanged"
      ? `${step}: nothing changed after ${sent}`
      : answer === "no way"
        ? `${step}: there is no way from ${words(last)}`
        : tries === 0
          ? `${step}: the screen reads nothing known, so nothing was clicked`
          : `${step}: what came of ${sent} cannot be told, the screen reads ${words(last)}`
  );
};
