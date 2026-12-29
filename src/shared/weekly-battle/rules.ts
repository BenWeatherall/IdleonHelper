// The Weekly Battle by the game's own rules: what a choice does to the battle.
// Pure, and exact to the last rounding: the planner looks ahead with it, and a
// Run compares it with the game after each pick. Where each rule comes from:
// docs/game-data/weekly-battle.md.

export type ChoiceKind = "attack" | "buff" | "misc";

/** One of the game's 22 choices, by its own list. */
export type Action = {
  kind: ChoiceKind;
  /** The part of the power that counts: its exponent. */
  exponent: number;
  factor: number;
  /** The count that its quantity is added to; "none" for no count. */
  adds: string;
};

/** The battle's own counts, by the game's one-letter names. One that is not
 *  there is 0. */
export type Counts = Readonly<Record<string, number>>;

export type BattleSetup = {
  /** The first difficulty's health, and how much more each next one has. */
  boss: { health: number; growth: number };
  actions: readonly Action[];
  /** The three choices of each character, as places in `actions`. */
  choices: readonly (readonly number[])[];
  /** From 0 to 1: what each character brings to its turn. */
  powers: readonly number[];
  /** More trophies for each difficulty, by finished Equinox clouds. */
  moreTrophies: number;
};

export type BattleState = {
  /** Whose turn it is, from 0; as many as `choices` when it is over. */
  turn: number;
  /** Dealt on the difficulty that is on. */
  damage: number;
  /** Difficulties beaten in this battle. */
  beaten: number;
  /** Most beaten this week: only more than that gives trophies. */
  best: number;
  trophies: number;
  counts: Counts;
};

export const DIFFICULTIES = 5;

/** Choices with a rule of their own, by the game's numbers. */
const RETRIGGERS_ON_ATTACK = 4;
const RETRIGGERS_ON_BUFF = 6;
const BLOCKS_ATTACK = 7;
const BLOCKS_ATTACK_TWICE = 9;
const BLOCKS_BUFF = 10;
const LAUGHS = 11;
const DOUBLES_BUFF = 12;
const TROPHY = 14;
const PER_ATTACK = 15;
const PER_BUFF = 16;
const RESTART_BY_MISC = 17;
const CRUSHES = 19;
const RESTART_BY_ATTACKS = 20;
const RESTART_BY_BUFFS = 21;
/** So that a restart works only once. */
const USED_UP = -100;

export const healthOf = (
  { boss }: Pick<BattleSetup, "boss">,
  beaten: number
): number => boss.health * boss.growth ** beaten;

export const isOver = (setup: BattleSetup, { turn }: BattleState): boolean =>
  turn >= setup.choices.length;

export const isBlocked = (kind: ChoiceKind, counts: Counts): boolean =>
  (kind === "attack" && (counts.f ?? 0) >= 1) ||
  (kind === "buff" && (counts.h ?? 0) >= 1);

/** The rows of this turn, 0 to 2, that take a click. */
export const openRows = (setup: BattleSetup, state: BattleState): number[] =>
  isOver(setup, state)
    ? []
    : [0, 1, 2].filter(
        (row) =>
          !isBlocked(
            setup.actions[setup.choices[state.turn]![row]!]!.kind,
            state.counts
          )
      );

/** The pick did nothing: the last character's extra turn gives back the turn
 *  that it takes, so it could be picked without end. */
export const isIdle = (before: BattleState, after: BattleState): boolean =>
  before.turn === after.turn &&
  before.damage === after.damage &&
  before.beaten === after.beaten &&
  before.trophies === after.trophies &&
  Object.keys({ ...before.counts, ...after.counts }).every(
    (name) => (before.counts[name] ?? 0) === (after.counts[name] ?? 0)
  );

/** All three choices are blocked: the turn is passed on, and nothing else. */
export const pass = (state: BattleState): BattleState => ({
  ...state,
  turn: state.turn + 1,
});

/** The battle after the choice in a row, which must not be blocked. */
export const pick = (
  setup: BattleSetup,
  state: BattleState,
  row: number
): BattleState => {
  const choice = setup.choices[state.turn]![row]!;
  const { kind, exponent, factor, adds } = setup.actions[choice]!;
  const power = setup.powers[state.turn]!;
  const c: Record<string, number> = { ...state.counts };
  const of = (name: string): number => c[name] ?? 0;
  const add = (name: string, by: number): void => {
    c[name] = of(name) + by;
  };
  let { turn, damage, beaten, best, trophies } = state;

  /** As it is at that moment: the counts change on the way. */
  const quantity = (): number => {
    const base = power ** exponent * factor;
    if (kind === "attack") {
      const attack = 1 + (of("a") + of("b")) / 100;
      const all = (1 + of("e") / 100) * 2 ** of("j");
      // In the game's own order, for the same last bit.
      return Math.floor(attack * all * power ** exponent * factor);
    }
    return Math.floor(
      kind === "buff"
        ? 2 ** Math.min(1, of("i")) * power ** exponent * factor
        : base
    );
  };
  const deal = (amount: number): void => {
    damage += amount;
    delete c.j;
  };

  c.f = Math.max(0, of("f") - 1);
  c.h = Math.max(0, of("h") - 1);

  if (kind === "attack") {
    const health = healthOf(setup, beaten);
    if (choice === LAUGHS && beaten < DIFFICULTIES) {
      damage = 0.7 * health;
    }
    let hit = quantity();
    if (choice === PER_ATTACK) {
      hit *= of("l");
    }
    if (choice === CRUSHES && damage >= 0.5 * health) {
      hit *= 2;
    }
    deal(hit);
    if (of("d") >= 1) {
      deal(of("d"));
    }
    if (choice === RETRIGGERS_ON_ATTACK) {
      add("d", hit);
    }
    if (choice === RETRIGGERS_ON_BUFF) {
      add("k", hit);
    }
    delete c.a;
  } else if (kind === "buff" && of("k") >= 1) {
    deal(of("k"));
  }

  switch (choice) {
    case RETRIGGERS_ON_ATTACK:
    case RETRIGGERS_ON_BUFF:
      break;
    case BLOCKS_ATTACK:
      add("f", 1);
      break;
    case BLOCKS_ATTACK_TWICE:
      add("f", 2);
      break;
    case BLOCKS_BUFF:
      // The game leaves out the boost that its text tells of.
      add("h", 1);
      break;
    case DOUBLES_BUFF:
      c.i = 1;
      break;
    case PER_BUFF:
      add(adds, quantity() * of("m"));
      break;
    default:
      if (adds !== "none") {
        add(adds, quantity());
      }
  }
  if (choice === TROPHY) {
    trophies++;
  }

  let isRewound = true;
  if (choice === PER_ATTACK && of("l") >= 3) {
    turn -= 2;
    c.l = 0;
  } else if (choice === PER_BUFF && of("m") >= 3) {
    turn -= 2;
    c.m = 0;
  } else if (choice === RESTART_BY_MISC && of("n") >= 2) {
    turn = -1;
    c.n = USED_UP;
  } else if (choice === RESTART_BY_ATTACKS && of("p") >= 9) {
    turn = -1;
    c.p = USED_UP;
  } else if (choice === RESTART_BY_BUFFS && of("q") >= 9) {
    turn = -1;
    c.q = USED_UP;
  } else if (turn === setup.choices.length - 1 && of("o") > 0.5) {
    turn--;
    add("o", -1);
  } else {
    isRewound = false;
  }
  if (!isRewound) {
    if (kind === "attack") {
      add("l", 1);
      add("p", 1);
    } else if (kind === "buff") {
      add("m", 1);
      add("q", 1);
      if (choice !== DOUBLES_BUFF) {
        c.i = 0;
      }
    } else {
      add("n", 1);
    }
  }
  turn = Math.max(0, turn + 1);

  while (beaten < DIFFICULTIES && damage >= healthOf(setup, beaten)) {
    damage -= healthOf(setup, beaten);
    beaten++;
    if (best < beaten) {
      best = beaten;
      trophies += Math.floor(6 + (beaten + 1) / 3 + setup.moreTrophies);
    }
    if (beaten === DIFFICULTIES) {
      damage = healthOf(setup, beaten);
    }
  }
  return { turn, damage, beaten, best, trophies, counts: c };
};
