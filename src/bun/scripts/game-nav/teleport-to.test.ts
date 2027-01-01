// The one way to change the map, by the images alone: on a stand-in for the
// world map, with no debug port.

import { expect, test } from "bun:test";
import { teleporterOf, teleportTo } from "./teleport";
import { createTownSim, type TownSimOptions } from "./testing/town-sim";

const go = async (options: TownSimOptions, to: number) => {
  const { deps, state, input } = createTownSim({ says: false, ...options });
  const went = await teleportTo(teleporterOf(deps), to);
  return {
    went,
    state,
    tabs: input.filter((one) => one.startsWith("click 38,")),
  };
};

test.each([
  ["the Troll Broodnest", 1, 258],
  ["the World 6 town", 258, 250],
  ["the World 7 town", 250, 300],
])("to %s", async (_, map, to) => {
  const { went, state } = await go({ map }, to);
  expect(went).toBe("arrived");
  expect(state).toMatchObject({ map: to, left: 9 });
});

test("the top tab is the highest world that is open", async () => {
  const { went, state, tabs } = await go({ map: 1, worlds: 6 }, 258);
  expect(went).toBe("arrived");
  expect(state.map).toBe(258);
  expect(tabs).toEqual(["click 38,86"]);
});

test("a world that is not open: no tab is clicked and no teleport goes", async () => {
  const { went, state, tabs } = await go({ map: 1, worlds: 6 }, 300);
  expect(went).toBe("closed");
  expect(state).toMatchObject({ map: 1, left: 10 });
  expect(tabs).toEqual([]);
});

test("there already: none goes", async () => {
  const { went, state } = await go({ map: 300 }, 300);
  expect(went).toBe("here");
  expect(state.left).toBe(10);
});

test("with none left the character stays", async () => {
  const { went, state } = await go({ map: 1, teleport: { left: 0 } }, 258);
  expect(went).toBe("stayed");
  expect(state.map).toBe(1);
});
