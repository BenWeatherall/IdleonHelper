// Finds the cheapest way from where the game is to where a Script wants it,
// and goes it one move at a time (ADR 0123). What the state is and which moves
// there are is the caller's; this knows nothing of the game.

export type Move<S> = {
  /** For the log, such as "teleport to the World 7 town". */
  name: string;
  /** What it costs from here; null when it cannot be made from here. */
  cost: (at: S) => number | null;
  /** The state it should lead to. Only planned with, never believed. */
  after: (at: S) => S;
  /** Makes it, and waits for what comes of it. The state is read again after. */
  make: (at: S) => Promise<void>;
  /** How often it may change nothing; not there: `TRIES`. */
  tries?: number;
};

/** More places than any way here needs. */
const MOST_PLACES = 200;

/** The cheapest row of moves to a state that is wanted; null when there is
 *  none. `placeOf` names a state: two of the same name are one place. */
export const planRoute = <S>(
  from: S,
  {
    isThere,
    moves,
    placeOf,
  }: {
    isThere: (at: S) => boolean;
    moves: readonly Move<S>[];
    placeOf: (at: S) => string;
  }
): Move<S>[] | null => {
  const open = [{ at: from, cost: 0, way: [] as Move<S>[] }];
  const done = new Set<string>();
  while (open.length > 0 && done.size < MOST_PLACES) {
    const cheapest = open.reduce((a, b) => (b.cost < a.cost ? b : a));
    open.splice(open.indexOf(cheapest), 1);
    if (isThere(cheapest.at)) {
      return cheapest.way;
    }
    const place = placeOf(cheapest.at);
    if (done.has(place)) {
      continue;
    }
    done.add(place);
    for (const move of moves) {
      const cost = move.cost(cheapest.at);
      if (cost !== null) {
        open.push({
          at: move.after(cheapest.at),
          cost: cheapest.cost + cost,
          way: [...cheapest.way, move],
        });
      }
    }
  }
  return null;
};

export type RouteEnd<S> =
  | { end: "there"; at: S }
  /** The state could not be read. */
  | { end: "cannot tell" }
  /** No row of moves leads there from this state. */
  | { end: "no way"; at: S }
  /** The moves did not lead where they should. */
  | { end: "stuck"; at: S; move: string };

/** Tries of one move that changes nothing. */
const TRIES = 3;
/** Moves in all, so that two that undo each other end too. */
const MOST_MOVES = 15;

/** Goes there: reads, plans, makes the first move, and starts over. */
export const followRoute = async <S>({
  read,
  progressOf,
  onMove,
  ...plan
}: {
  read: () => Promise<S | null>;
  isThere: (at: S) => boolean;
  moves: readonly Move<S>[];
  placeOf: (at: S) => string;
  /** Finer than `placeOf`: what differs when a move did something, though the
   *  place is the same, as on a long walk. */
  progressOf: (at: S) => string;
  onMove: (move: Move<S>, at: S) => void;
}): Promise<RouteEnd<S>> => {
  let last = { move: "", progress: "", tries: 0 };
  for (let made = 0; ; made++) {
    const at = await read();
    if (at === null) {
      return { end: "cannot tell" };
    }
    if (plan.isThere(at)) {
      return { end: "there", at };
    }
    const next = planRoute(at, plan)?.[0];
    if (next === undefined) {
      return { end: "no way", at };
    }
    const progress = progressOf(at);
    const isAgain = last.move === next.name && last.progress === progress;
    last = { move: next.name, progress, tries: isAgain ? last.tries + 1 : 1 };
    if (last.tries > (next.tries ?? TRIES) || made >= MOST_MOVES) {
      return { end: "stuck", at, move: next.name };
    }
    onMove(next, at);
    await next.make(at);
  }
};
