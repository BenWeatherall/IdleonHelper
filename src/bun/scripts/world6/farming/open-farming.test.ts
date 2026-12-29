import { expect, test } from "bun:test";
import type { Game } from "../../../game/game";
import { createCancellationToken } from "../../../utils/cancellation-token";
import {
  createTownSim,
  type TownSimOptions,
} from "../../game-nav/testing/town-sim";
import { openFarming } from "./open-farming";

const BAG = "ui/map/world-6/town/farming/compost_bag";
const TOWN = 250;

/** The simulated town, with the bag as the images see it. */
const open = async (
  options: TownSimOptions,
  { isBagSeen = true, isFarmSeen = false } = {}
) => {
  const from = Date.now();
  const sim = createTownSim({
    cameraX: 200,
    walksMs: 200,
    ...options,
    now: () => Date.now() - from,
  });
  const inner = sim.deps.game;
  const bag = () =>
    isBagSeen && sim.state.screen?.name === "farming"
      ? [{ point: { x: 74, y: 54 }, score: 1 }]
      : [];
  const game: Game = {
    ...inner,
    look: (async (target: { image?: string }, more: never) =>
      target.image === BAG
        ? bag()
        : inner.look(target as never, more)) as unknown as Game["look"],
    waitFor: (async (target: { image?: string }, more: never) =>
      target.image === BAG
        ? bag()
        : inner.waitFor(target as never, more)) as unknown as Game["waitFor"],
    clickWhenSeen: (async (target: never, more: never) => {
      if (!isFarmSeen) {
        return inner.clickWhenSeen(target, more);
      }
      sim.input.push("click the farm's image");
      sim.state.screen = { name: "farming" };
      return { point: { x: 337, y: 113 }, score: 1 };
    }) as Game["clickWhenSeen"],
  };
  const opened = await openFarming(
    game,
    createCancellationToken(),
    sim.deps.log
  );
  return { ...sim, opened };
};

test("opens it by the game's own state", async () => {
  const { opened, input } = await open({ map: TOWN });
  expect(opened).toBe("open");
  expect(input).toEqual(["click 337,113"]);
});

test("no further click when the game has it open but it is not seen", async () => {
  const { opened, input } = await open(
    { map: TOWN, screen: { name: "farming" } },
    { isBagSeen: false, isFarmSeen: true }
  );
  expect(opened).toBe("closed");
  expect(input).toEqual([]);
});

test("the images do not go where the way is barred", async () => {
  const { opened, input } = await open(
    { map: 1, teleport: { isDeadly: true } },
    { isFarmSeen: true }
  );
  expect(opened).toBe("barred");
  expect(input).toEqual([]);
});

test("without the debug port: open already, by its image, or not at all", async () => {
  const already = await open({
    map: TOWN,
    says: false,
    screen: { name: "farming" },
  });
  expect(already.opened).toBe("open");
  expect(already.input).toEqual([]);
  const byImage = await open({ map: TOWN, says: false }, { isFarmSeen: true });
  expect(byImage.opened).toBe("open");
  expect(byImage.input).toEqual(["click the farm's image"]);
  expect((await open({ map: 1, says: false })).opened).toBe("closed");
});
