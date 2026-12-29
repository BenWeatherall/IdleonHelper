import { expect, test } from "bun:test";
import type { Game } from "../../../game/game";
import { createCancellationToken } from "../../../utils/cancellation-token";
import {
  createTownSim,
  type TownSimOptions,
} from "../../game-nav/testing/town-sim";
import { openSummoning } from "./open-summoning";
import { INFINITY_ICON } from "./summoning-constants";

const TOWN = 250;

/** The simulated town, with the panel as the images see it. */
const open = async (options: TownSimOptions, isTableSeen = false) => {
  const from = Date.now();
  const sim = createTownSim({
    cameraX: 200,
    ...options,
    now: () => Date.now() - from,
  });
  const inner = sim.deps.game;
  const panel = () =>
    sim.state.screen?.name === "summoning"
      ? [{ point: { x: 670, y: 60 }, score: 1 }]
      : [];
  const game: Game = {
    ...inner,
    look: (async (target: { infinity?: unknown }, more: never) =>
      target.infinity
        ? { infinity: panel(), begin: [] }
        : inner.look(target as never, more)) as unknown as Game["look"],
    waitFor: (async (target: { image?: string }, more: never) =>
      target.image === INFINITY_ICON
        ? panel()
        : inner.waitFor(target as never, more)) as unknown as Game["waitFor"],
    clickWhenSeen: (async (target: never, more: never) => {
      if (!isTableSeen) {
        return inner.clickWhenSeen(target, more);
      }
      sim.input.push("click the table's image");
      sim.state.screen = { name: "summoning" };
      return { point: { x: 319, y: 332 }, score: 1 };
    }) as Game["clickWhenSeen"],
  };
  const error = await openSummoning(
    game,
    createCancellationToken(),
    sim.deps.log
  ).then(
    () => null,
    (e: Error) => e.message
  );
  return { ...sim, error };
};

test("opens it by the game's own state", async () => {
  const { error, input } = await open({ map: TOWN });
  expect(error).toBeNull();
  expect(input).toEqual(["click 319,332"]);
});

test("the images do not go where the way is barred", async () => {
  const { error, input } = await open(
    { map: 1, teleport: { isDeadly: true } },
    true
  );
  expect(error).toContain("no way");
  expect(input).toEqual([]);
});

test("without the debug port: open already, by its image, or not at all", async () => {
  const already = await open({
    map: TOWN,
    says: false,
    screen: { name: "summoning" },
  });
  expect(already.error).toBeNull();
  expect(already.input).toEqual([]);
  const byImage = await open({ map: TOWN, says: false }, true);
  expect(byImage.error).toBeNull();
  expect(byImage.input).toEqual(["click the table's image"]);
  expect((await open({ map: 1, says: false })).error).toContain("not open");
});
