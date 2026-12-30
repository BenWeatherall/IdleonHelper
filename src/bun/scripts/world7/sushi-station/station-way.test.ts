// Opening the station by the game's own state (ADR 0123), and by the images
// when that cannot tell.

import { describe, expect, test } from "bun:test";
import type { Game } from "../../../game/game";
import { createCancellationToken } from "../../../utils/cancellation-token";
import {
  createTownSim,
  type TownSimOptions,
} from "../../game-nav/testing/town-sim";
import { STATION_LABEL } from "../../game-nav/world-7-town";
import { openStation, STATION_TABS, TAB_REQUEST } from "./station";

const TOWN = 300;

/** The simulated town, with the station's tabs as the images see them. */
const open = async (
  options: TownSimOptions,
  { labelByImage = false }: { labelByImage?: boolean } = {}
) => {
  const from = Date.now();
  const sim = createTownSim({ ...options, now: () => Date.now() - from });
  const inner = sim.deps.game;
  const isOpen = () => sim.state.screen?.name === "sushi station";
  const seen = (target: unknown): object | null => {
    if (target === STATION_TABS) {
      const tab = isOpen() ? [{ point: { x: 787, y: 70 }, score: 1 }] : [];
      return { sushiTab: tab, upgradeTab: [] };
    }
    return target === STATION_LABEL && labelByImage
      ? [{ point: { x: 527, y: 93 }, score: 1 }]
      : null;
  };
  const game: Game = {
    ...inner,
    look: (async (target: never, more: never) =>
      seen(target) ?? inner.look(target, more)) as Game["look"],
    waitFor: (async (target: never, more: never) =>
      seen(target) ?? inner.waitFor(target, more)) as Game["waitFor"],
    readSlots: async (request) => {
      const read = await inner.readSlots(request);
      // The SUSHI tab's icon has its outline.
      return request.positions === TAB_REQUEST.positions
        ? {
            ...read,
            slots: read.slots.map((slot, i) => ({
              ...slot,
              bright: i === 0 ? 940 : 1000,
            })),
          }
        : read;
    },
  };
  const isOpened = await openStation(
    game,
    createCancellationToken(),
    sim.deps.log
  );
  return { ...sim, isOpened };
};

describe("opening the Sushi Station", () => {
  test("by the game's own state", async () => {
    const { isOpened, input, log } = await open({ map: TOWN });
    expect(isOpened).toBe(true);
    expect(input).toEqual(["click 280,540", "hover 527,93", "click 527,93"]);
    expect(log).toContain("station opened — by the game's own state");
  });

  test("by the images without the debug port", async () => {
    const { isOpened, input } = await open(
      { map: TOWN, says: false },
      { labelByImage: true }
    );
    expect(isOpened).toBe(true);
    expect(input).toEqual(["click 527,93"]);
  });

  test("not at all with the relic: the images would teleport too", async () => {
    const { isOpened, input } = await open({
      map: 1,
      teleport: { isDeadly: true },
    });
    expect(isOpened).toBe(false);
    expect(input).toEqual([]);
  });
});
