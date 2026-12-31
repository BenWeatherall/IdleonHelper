import { describe, expect, test } from "bun:test";
import type { LiveWhereabouts, OpenScreen } from "../../../game/game";
import { GAME_NODES, type GameNodeId } from "./game-nodes";
import { type Destination, goTo, type Hands, type WayOut } from "./go-to";

const MUSHROOMS = 1;
const TOWN_3 = 100;
const TOWN_7 = 300;

type World = {
  map?: number;
  inside?: GameNodeId | "unknown" | null;
  auto?: "on" | "off" | null;
  takesKeys?: boolean;
  teleport?: Partial<LiveWhereabouts["teleport"]>;
  /** What the way out of the open Game-node answers, in place of leaving. */
  staysIn?: WayOut;
  /** How many of each move are lost, from the first. */
  loses?: Partial<Record<keyof Hands, number>>;
  /** False as without the debug port. */
  says?: boolean;
  /** How often the game says that it is between two maps, after a teleport. */
  changesFor?: number;
  /** The same, from the start. */
  startsChangingFor?: number;
};

const SKILLS = new Set<World["inside"]>(["grimoire", "compass", "tesseract"]);

const screenOf = (inside: World["inside"]): OpenScreen | null => {
  switch (inside) {
    case null:
    case undefined:
      return { name: "none" };
    case "unknown":
      return null;
    case "cards":
      return { name: "codex", isQuickRef: false, isCards: true };
    case "codex":
      return { name: "codex", isQuickRef: false };
    case "construction":
      return { name: "construction", tab: "cogs" };
    default:
      return { name: inside };
  }
};

/** A game that takes the moves as the real one should. */
const travel = async (
  world: World,
  to: Destination,
  options?: { mayUse?: number }
) => {
  const state = {
    map: world.map ?? MUSHROOMS,
    inside: world.inside ?? null,
    auto: world.auto === undefined ? ("off" as const) : world.auto,
    takesKeys: world.takesKeys ?? true,
    left: world.teleport?.left ?? 10,
  };
  const loses = { ...world.loses };
  const made: string[] = [];
  let clock = 0;
  let changing = world.startsChangingFor ?? 0;
  const hand = (kind: keyof Hands, what: string, act: () => void): void => {
    if (changing > 0) {
      throw new Error(`"${what}" between two maps`);
    }
    made.push(what);
    const lost = loses[kind] ?? 0;
    if (lost > 0) {
      loses[kind] = lost - 1;
    } else {
      act();
    }
  };
  const says = world.says ?? true;
  const end = await goTo(
    {
      game: {
        whereabouts: async () =>
          says
            ? {
                map: state.map,
                // As the real one: none is named over the attacks.
                screen: SKILLS.has(state.inside)
                  ? null
                  : screenOf(state.inside),
                isSettled: changing === 0 && state.inside === null,
                isChangingMap: changing > 0 && changing-- > 0,
                takesKeys: state.takesKeys,
                teleport: {
                  companion: 0,
                  townsFree: false,
                  freeMaps: [],
                  isDeadly: false,
                  ...world.teleport,
                  left: state.left,
                },
                stationButton: null,
                farm: null,
                summoningTable: null,
                weeklyBoss: null,
                trader: null,
                quickRef: null,
                auto: state.auto,
                bar: {
                  attacks: null,
                  auto: null,
                  items: null,
                  codex: null,
                  map: null,
                  players: null,
                },
              }
            : null,
        openScreen: async () => (says ? screenOf(state.inside) : null),
      },
      wait: async (ms) => {
        clock += ms;
      },
      now: () => clock,
      log: () => {},
      hands: {
        leave: async (inside) => {
          if (world.staysIn) {
            made.push(`leave ${inside}`);
            return world.staysIn;
          }
          hand("leave", `leave ${inside}`, () => {
            state.inside = null;
          });
          return { way: "out" };
        },
        teleport: async (map) =>
          hand("teleport", `teleport ${map}`, () => {
            state.map = map;
            state.left--;
            changing = world.changesFor ?? 0;
          }),
        enter: async (node) =>
          hand("enter", `enter ${node}`, () => {
            state.inside = node;
          }),
        setAuto: async (auto) =>
          hand("setAuto", `AUTO ${auto}`, () => {
            state.auto = auto;
          }),
        // As the click on CODEX that gives the focus.
        giveKeys: async () =>
          hand("giveKeys", "give keys", () => {
            state.takesKeys = true;
            state.inside = "codex";
          }),
      },
    },
    to,
    options
  );
  return { end, made, state };
};

const nodes = Object.keys(GAME_NODES) as GameNodeId[];
const enterable = nodes.filter((node) => GAME_NODES[node].length > 0);

describe("from any Game-node to any other", () => {
  test.each(enterable)("%s is reached, by the way out of each", async (to) => {
    for (const from of [...nodes, "unknown" as const]) {
      if (from === to) {
        continue;
      }
      const { end, made, state } = await travel(
        { map: TOWN_3, inside: from },
        to
      );
      expect({ from, end, first: made[0], inside: state.inside }).toEqual({
        from,
        end: { end: "there" },
        first: `leave ${from}`,
        inside: to,
      });
    }
  });

  test.each(nodes)("%s is left to the map it was opened on", async (from) => {
    const { end, made, state } = await travel(
      { map: TOWN_3, inside: from },
      TOWN_3
    );
    expect(end).toEqual({ end: "there" });
    expect(made).toEqual([`leave ${from}`]);
    expect(state.map).toBe(TOWN_3);
  });
});

describe("the map", () => {
  test("stays the same for one that opens anywhere", async () => {
    const { made, state } = await travel({ map: TOWN_3 }, "construction");
    expect(made).toEqual(["enter construction"]);
    expect(state.map).toBe(TOWN_3);
  });

  test("is changed for one that opens on a certain map", async () => {
    const { made } = await travel({ inside: "items" }, "farming");
    expect(made).toEqual(["leave items", "teleport 250", "enter farming"]);
  });

  test("is not changed when the character is on it", async () => {
    const { made } = await travel(
      { map: TOWN_7, inside: "research" },
      "minehead"
    );
    expect(made).toEqual(["leave research", "enter minehead"]);
  });

  test("a change of it is waited for", async () => {
    const { end, made } = await travel({ changesFor: 5 }, "farming");
    expect(end).toEqual({ end: "there" });
    expect(made).toEqual(["teleport 250", "enter farming"]);
  });
});

describe("between two maps", () => {
  test("nothing is sent, also with a screen still open", async () => {
    const { end, made } = await travel(
      { inside: "items", startsChangingFor: 5 },
      "alchemy"
    );
    expect(end).toEqual({ end: "there" });
    expect(made).toEqual(["leave items", "enter alchemy"]);
  });
});

describe("attributes", () => {
  test("AUTO goes off on arrival, right before the way in", async () => {
    const { made } = await travel({ auto: "on" }, "sushi station");
    expect(made).toEqual(["teleport 300", "AUTO off", "enter sushi station"]);
  });

  test("AUTO is left alone where it does not matter", async () => {
    const { made, state } = await travel({ auto: "on" }, "alchemy");
    expect(made).toEqual(["enter alchemy"]);
    expect(state.auto).toBe("on");
  });

  test("AUTO that cannot be told holds nothing up", async () => {
    const { made } = await travel({ map: TOWN_7, auto: null }, "research");
    expect(made).toEqual(["enter research"]);
  });

  test("the Codex that gave the game keys is left again", async () => {
    const { end, made } = await travel(
      { map: TOWN_7, takesKeys: false },
      "research"
    );
    expect(end).toEqual({ end: "there" });
    expect(made).toEqual(["give keys", "leave codex", "enter research"]);
  });
});

describe("when it does not get there", () => {
  test("nothing is sent when it is there already", async () => {
    const { end, made } = await travel({ inside: "alchemy" }, "alchemy");
    expect(end).toEqual({ end: "there" });
    expect(made).toEqual([]);
  });

  test("a blocked way out ends it, and says why", async () => {
    const why = "an unfinished Minehead game stands";
    const { end, made } = await travel(
      { map: TOWN_7, inside: "minehead", staysIn: { way: "blocked", why } },
      "research"
    );
    expect(end).toEqual({ end: "blocked", inside: "minehead", why });
    expect(made).toEqual(["leave minehead"]);
  });

  test("a way out that cannot tell ends it", async () => {
    const { end, made } = await travel(
      { inside: "minehead", staysIn: { way: "cannot tell" } },
      "items"
    );
    expect(end).toEqual({ end: "cannot tell" });
    expect(made).toEqual(["leave minehead"]);
  });

  test("a lost move is made again, three times at most", async () => {
    const once = await travel({ loses: { enter: 1 } }, "items");
    expect(once.end).toEqual({ end: "there" });
    expect(once.made).toEqual(["enter items", "enter items"]);
    const always = await travel({ loses: { enter: 99 } }, "items");
    expect(always.end).toEqual({ end: "stuck", move: "enter items" });
    expect(always.made).toHaveLength(3);
  });

  test.each<[string, World, { mayUse?: number }]>([
    ["no teleport is left", { teleport: { left: 0 } }, {}],
    [
      "a teleport would kill the character",
      { teleport: { isDeadly: true } },
      {},
    ],
    ["none may be used up", {}, { mayUse: 0 }],
  ])("nothing is sent when %s", async (_, world, options) => {
    const { end, made } = await travel(world, "farming", options);
    expect(end).toEqual({ end: "no way" });
    expect(made).toEqual([]);
  });

  test("a free teleport is made though none may be used up", async () => {
    const { end } = await travel({ teleport: { freeMaps: [250] } }, "farming", {
      mayUse: 0,
    });
    expect(end).toEqual({ end: "there" });
  });

  test("no way into one that has none", async () => {
    const { end, made } = await travel({}, "afkInfo");
    expect(end).toEqual({ end: "no way" });
    expect(made).toEqual([]);
  });

  test("cannot tell without the debug port, and nothing is sent", async () => {
    const { end, made } = await travel({ says: false }, "items");
    expect(end).toEqual({ end: "cannot tell" });
    expect(made).toEqual([]);
  });
});
