// What all ways share, on a stand-in for the game: from each part of the game to
// each other one. What only one way does is tested beside it.

import { describe, expect, test } from "bun:test";
import type { OpenScreen } from "../../../game/game";
import { createTownSim, type TownSimOptions } from "../testing/town-sim";
import { goTo } from "./go-to";
import { type Destination, GAME_NODES, type GameNodeId } from "./graph";

const MUSHROOMS = 1;
const TOWN_3 = 100;
const TOWN_6 = 250;
const TOWN_7 = 300;

const go = async (
  options: TownSimOptions,
  to: Destination,
  more?: { mayUse?: number }
) => {
  // Where every town has its place in the window, or a walk away.
  const sim = createTownSim({ arrivesAt: 300, ...options });
  return { ...sim, end: await goTo(sim.deps, to, more) };
};

const screenOf = (node: GameNodeId): OpenScreen => {
  switch (node) {
    case "cards":
      return { name: "codex", isQuickRef: false, isCards: true };
    case "codex":
      return { name: "codex", isQuickRef: false };
    case "construction":
      return { name: "construction", tab: "cogs" };
    default:
      return { name: node };
  }
};

const nodes = Object.keys(GAME_NODES) as GameNodeId[];
const ways = nodes.flatMap((id) => {
  const way = GAME_NODES[id];
  return typeof way === "string" ? [] : [{ id: id as Destination, way }];
});
const byMap = ways.filter(({ way }) => way.from !== "anywhere");
const anywhere = ways.filter(({ way }) => way.from === "anywhere");

describe("from every part of the game", () => {
  test.each(byMap)("to $id, on its map", async ({ id }) => {
    for (const from of nodes.filter((node) => node !== id)) {
      const { end, state } = await go(
        { map: TOWN_3, screen: screenOf(from) },
        id
      );
      expect({ from, end, screen: state.screen?.name }).toEqual({
        from,
        end: "there",
        screen: id as OpenScreen["name"],
      });
    }
  });

  test.each(anywhere)("to $id, on the map it is on", async ({ id, way }) => {
    for (const from of nodes) {
      const { end, state } = await go(
        { map: TOWN_3, screen: screenOf(from) },
        id
      );
      expect({ from, end, map: state.map, left: state.left }).toEqual({
        from,
        end: "there",
        map: TOWN_3,
        left: 10,
      });
      expect(way.from).toBe("anywhere");
    }
  });
});

describe("the fastest way from where it is", () => {
  const TOWN_1 = 0;
  const costsOne = { freeMaps: [TOWN_1], townsFree: true };

  test("by a town that is free, where the straight way uses up a teleport", async () => {
    const { end, state, log } = await go(
      { map: MUSHROOMS, teleport: costsOne },
      "sushi station"
    );
    expect({ end, left: state.left }).toEqual({ end: "there", left: 10 });
    expect(log.filter((line) => line.startsWith("teleport to"))).toEqual([
      "teleport to the World 1 town, from map 1",
      "teleport to the World 7 town, from map 0",
    ]);
  });

  test("a row of teleports uses up no more than the trip may", async () => {
    const { end, input } = await go(
      { map: MUSHROOMS, teleport: { townsFree: true } },
      "sushi station",
      { mayUse: 0 }
    );
    expect(end).toBe("barred");
    expect(input).toEqual([]);
  });

  test("from one tab of the Codex to another, which stays open", async () => {
    const { end, input } = await go(
      { map: MUSHROOMS, screen: { name: "codex", isQuickRef: true } },
      "cards"
    );
    expect(end).toBe("there");
    expect(input).toEqual(["click 671,132"]);
  });
});

describe("a change of the map", () => {
  test("closes what is open: the way goes on from the bare map", async () => {
    // The character is moved while Items is open, as when it dies.
    const sim = createTownSim({
      map: MUSHROOMS,
      screen: { name: "items" },
      arrivesAt: 300,
    });
    sim.deps.game.click = async ({ x, y }) => {
      sim.input.push(`click ${x},${y}`);
      if (sim.input.length > 1) {
        sim.state.screen = { name: "farming" };
        return;
      }
      sim.state.map = TOWN_6;
      sim.state.cameraX = 300;
      sim.state.screen = { name: "none" };
    };
    expect(await goTo(sim.deps, "farming")).toBe("there");
    expect(sim.state.left).toBe(10);
    expect(sim.input).toEqual(["click 584,539", "click 237,113"]);
  });
});

describe("attributes", () => {
  test("AUTO is left alone where it does not matter", async () => {
    const { end, log } = await go({ map: TOWN_6, auto: "on" }, "farming");
    expect(end).toBe("there");
    expect(log.join()).not.toContain("AUTO");
  });

  test("AUTO goes off on arrival, right before the walk that needs it", async () => {
    const { end, log } = await go(
      { map: MUSHROOMS, auto: "on" },
      "Legumulyte's ledge"
    );
    expect(end).toBe("there");
    const teleported = log.findIndex((line) => line.includes("the teleport"));
    const needed = log.findIndex((line) => line.includes("needs AUTO off"));
    expect(teleported).toBeGreaterThanOrEqual(0);
    expect(needed).toBeGreaterThan(teleported);
  });
});

describe("when it does not get there", () => {
  test("a move that never lands is made three times at most", async () => {
    const { end, input } = await go(
      { map: TOWN_7, loses: { click: 99 } },
      "items"
    );
    expect(end).toBe("failed");
    expect(input).toHaveLength(3);
  });

  test("a free teleport is made though none may be used up", async () => {
    const { end } = await go(
      { map: MUSHROOMS, teleport: { freeMaps: [TOWN_6] } },
      "farming",
      { mayUse: 0 }
    );
    expect(end).toBe("there");
  });

  test("a screen that is not known, to a panel: the images are the way", async () => {
    const { end, input } = await go({ map: TOWN_3, screen: null }, "storage");
    expect(end).toBe("cannot tell");
    expect(input).toEqual([]);
  });
});
