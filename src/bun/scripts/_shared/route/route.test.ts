import { describe, expect, test } from "bun:test";
import { followRoute, type Move, planRoute } from "./route";

type At = { place: string; step: number };
const at = (place: string, step = 0): At => ({ place, step });
const placeOf = ({ place }: At) => place;

/** Moves between places, "a>b" at a cost. */
const moves = (
  ways: Record<string, number>,
  make: (to: string) => void = () => {}
): Move<At>[] =>
  Object.entries(ways).map(([name, cost]) => {
    const [from, to] = name.split(">") as [string, string];
    return {
      name,
      cost: ({ place }) => (place === from ? cost : null),
      after: () => at(to),
      make: async () => make(to),
    };
  });

describe("planning", () => {
  const plan = (ways: Record<string, number>, to = "c") =>
    planRoute(at("a"), {
      isThere: ({ place }) => place === to,
      moves: moves(ways),
      placeOf,
    })?.map(({ name }) => name) ?? null;

  test("the cheapest way, not the shortest", () => {
    expect(plan({ "a>c": 10, "a>b": 1, "b>c": 1 })).toEqual(["a>b", "b>c"]);
    expect(plan({ "a>c": 1, "a>b": 1, "b>c": 1 })).toEqual(["a>c"]);
  });

  test("no move when it is there, null when there is no way", () => {
    expect(plan({ "a>b": 1 }, "a")).toEqual([]);
    expect(plan({ "a>b": 1, "b>a": 1 })).toBeNull();
  });
});

describe("following", () => {
  const follow = async (
    ways: Record<string, number>,
    arrive: (to: string, now: At) => At | null
  ) => {
    let now: At | null = at("a");
    const made: string[] = [];
    const end = await followRoute<At>({
      read: async () => now,
      isThere: ({ place }) => place === "c",
      moves: moves(ways, (to) => {
        now = arrive(to, now!);
      }),
      placeOf,
      progressOf: ({ place, step }) => `${place} ${step}`,
      onMove: ({ name }) => made.push(name),
    });
    return { end: end.end, made };
  };

  test("plans anew from where a move really led", async () => {
    let strays = 1;
    const { end, made } = await follow({ "a>b": 1, "b>c": 1, "x>a": 1 }, (to) =>
      at(to === "b" && strays-- > 0 ? "x" : to)
    );
    expect(end).toBe("there");
    expect(made).toEqual(["a>b", "x>a", "a>b", "b>c"]);
  });

  test("a move that changes nothing is made three times", async () => {
    const { end, made } = await follow({ "a>c": 1 }, (_, now) => now);
    expect(end).toBe("stuck");
    expect(made).toHaveLength(3);
  });

  test("a move that gets on is made more often, but not for ever", async () => {
    let left = 6;
    const walk = await follow({ "a>c": 1 }, (_, { step }) =>
      left-- > 0 ? at("a", step + 1) : at("c")
    );
    expect(walk.end).toBe("there");
    const endless = await follow({ "a>c": 1 }, (_, { step }) =>
      at("a", step + 1)
    );
    expect(endless.end).toBe("stuck");
    expect(endless.made).toHaveLength(15);
  });

  test("ends when the state cannot be read, or no move is left", async () => {
    expect((await follow({ "a>c": 1 }, () => null)).end).toBe("cannot tell");
    expect((await follow({ "a>b": 1, "b>c": 1 }, () => at("x"))).end).toBe(
      "no way"
    );
  });
});
