// The picks of a Weekly Battle that give the most trophies, by looking ahead
// with the game's own rules. Every pick can be tried only for the last few
// characters: a restart doubles the turns, and each turn triples the ways. So
// the ways are followed pick by pick, and of those that stand at the same place
// only the best few of each kind go on. Pure and heavy: it runs in a worker
// (ADR 0014).

import {
  type BattleSetup,
  type BattleState,
  DIFFICULTIES,
  healthOf,
  isIdle,
  isOver,
  openRows,
  pass,
  pick,
} from "./rules";

export type BattlePlan = {
  /** The rows to pick, 0 to 2, from the state on. A turn with no open row is
   *  passed on and is not in it. */
  rows: number[];
  /** The battle after them. */
  end: BattleState;
};

/** Of the ways at one place, so many go on by each outlook. */
export const WIDTH = 60;
/** How much the turns to come count: what is best at the end may have the
 *  least damage now. */
const OUTLOOKS = [0, 0.5, 1, 2] as const;
/** More picks than any battle has: each restart works once. */
const MOST_PICKS = 200;

type Way = {
  state: BattleState;
  row: number;
  before: Way | null;
};

const trophiesFor = (setup: BattleSetup, beaten: number): number =>
  Math.floor(6 + (beaten + 1) / 3 + setup.moreTrophies);

/** What the damage is worth in trophies, with a part for a part. */
const worthOf = (
  setup: BattleSetup,
  { best, trophies }: BattleState,
  total: number
): number => {
  let left = total;
  let worth = trophies;
  for (let beaten = 0; beaten < DIFFICULTIES; beaten++) {
    const part = Math.min(1, left / healthOf(setup, beaten));
    if (beaten >= best) {
      worth += part * trophiesFor(setup, beaten + 1);
    }
    left -= healthOf(setup, beaten);
    if (left <= 0) {
      break;
    }
  }
  return worth;
};

const totalOf = (setup: BattleSetup, state: BattleState): number => {
  let total = state.damage;
  for (let beaten = 0; beaten < state.beaten; beaten++) {
    total += healthOf(setup, beaten);
  }
  return total;
};

/** What decides which turns and choices can come. Two ways with the same are
 *  at the same place, and only damage and trophies tell them apart. */
const createPlaceOf = (setup: BattleSetup) => {
  const all = new Set(setup.choices.flat());
  /** Counts that a choice of this week looks at, and the most it asks for. */
  const looksAt = (
    [
      [15, "l", 99],
      [16, "m", 99],
      [17, "n", 2],
      [20, "p", 9],
      [21, "q", 9],
    ] as const
  ).filter(([choice]) => all.has(choice));
  return ({ turn, counts }: BattleState): string => {
    let place = `${turn},${counts.f ?? 0},${counts.h ?? 0},${counts.o ?? 0},${counts.i ?? 0}`;
    for (const [, name, most] of looksAt) {
      place += `,${Math.min(most, counts[name] ?? 0)}`;
    }
    return place;
  };
};

/** Below 0 when `a` is the better end. */
const compareEnds = (a: BattleState, b: BattleState): number =>
  b.trophies - a.trophies || b.beaten - a.beaten || b.damage - a.damage;

export const planBattle = (
  setup: BattleSetup,
  start: BattleState,
  width: number = WIDTH
): BattlePlan => {
  const placeOf = createPlaceOf(setup);
  const attacks = setup.choices
    .flat()
    .map((choice) => setup.actions[choice]!)
    .filter(({ kind }) => kind === "attack");
  const usual =
    attacks.reduce((sum, { factor }) => sum + factor, 0) /
    Math.max(1, attacks.length) /
    2;

  /** What one more turn is likely to deal. */
  const perTurn = ({ counts }: BattleState): number =>
    0.5 *
    (usual * (1 + (counts.b ?? 0) / 100) * (1 + (counts.e ?? 0) / 100) +
      (counts.d ?? 0) +
      (counts.k ?? 0));
  /** What waits for the next attack only. */
  const once = ({ counts }: BattleState): number =>
    usual * ((counts.a ?? 0) / 100 + 2 ** (counts.j ?? 0) - 1);

  let end: Way | null = null;
  const finish = (way: Way): void => {
    if (end === null || compareEnds(way.state, end.state) < 0) {
      end = way;
    }
  };
  /** Turns with no open row are passed on. */
  const settle = (state: BattleState): BattleState => {
    let at = state;
    while (!isOver(setup, at) && openRows(setup, at).length === 0) {
      at = pass(at);
    }
    return at;
  };

  let ways: Way[] = [{ state: settle(start), row: -1, before: null }];
  for (let picks = 0; picks < MOST_PICKS && ways.length > 0; picks++) {
    const places = new Map<string, Way[]>();
    for (const way of ways) {
      if (isOver(setup, way.state)) {
        finish(way);
        continue;
      }
      for (const row of openRows(setup, way.state)) {
        const picked = pick(setup, way.state, row);
        if (isIdle(way.state, picked)) {
          continue;
        }
        const next: Way = {
          state: settle(picked),
          row,
          before: way,
        };
        const place = placeOf(next.state);
        const same = places.get(place);
        if (same === undefined) {
          places.set(place, [next]);
        } else {
          same.push(next);
        }
      }
    }
    ways = [];
    for (const same of places.values()) {
      if (same.length <= width) {
        ways.push(...same);
        continue;
      }
      const left = Math.max(0, setup.choices.length - same[0]!.state.turn);
      const kept = new Set<Way>();
      for (const outlook of OUTLOOKS) {
        same
          .map((way) => {
            const total =
              totalOf(setup, way.state) +
              (left === 0 ? 0 : outlook) *
                (left * perTurn(way.state) + once(way.state));
            return { way, worth: worthOf(setup, way.state, total), total };
          })
          .sort((a, b) => b.worth - a.worth || b.total - a.total)
          .slice(0, width)
          .forEach(({ way }) => kept.add(way));
      }
      ways.push(...kept);
    }
  }
  if (end === null) {
    throw new Error("The battle came to no end");
  }
  const rows: number[] = [];
  for (
    let way: Way | null = end as Way;
    way.before !== null;
    way = way.before
  ) {
    rows.push(way.row);
  }
  return { rows: rows.reverse(), end: (end as Way).state };
};
