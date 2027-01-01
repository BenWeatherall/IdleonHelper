// The Scripts that open their screen by the one way to go anywhere (ADR 0200):
// each goes by the game's own state, and spends no teleport on it.

import { describe, expect, test } from "bun:test";
import type { LiveEmperor, LiveTraps } from "../../../game/game";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { toDrone } from "../../world3/trapping/trap-panel";
import { openBannerByData } from "../../world6/boss/banner";
import { openScreen } from "../../world7/minehead/game-end";
import { openSkill } from "../attack-bar";
import { createTownSim, type TownSimOptions } from "../testing/town-sim";

const TOWN_3 = 100;
const CASTLE = 264;
const TOWN_7 = 300;
/** A teleport there costs one. */
const MUSHROOMS = 1;
const COSTS = { companion: 0, townsFree: false, freeMaps: [] };

describe("Minehead", () => {
  const open = async (options: TownSimOptions) => {
    const sim = createTownSim(options);
    const { readSlots } = sim.deps.game;
    // The X of the open screen.
    sim.deps.game.readSlots = async (request) =>
      sim.state.screen?.name === "minehead"
        ? {
            slots: request.positions.map(() => ({
              value: null,
              best: 99,
              nextBest: 99,
              nearest: 0,
              hsv: { h: 0, s: 255, v: 255 },
              bright: 0,
            })),
            timedOut: false,
          }
        : readSlots(request);
    const why = await openScreen({
      ...sim.deps,
      token: createCancellationToken(),
    });
    return { ...sim, why };
  };

  test("opens in the town", async () => {
    const { why, state } = await open({ map: TOWN_7 });
    expect(why).toBeNull();
    expect(state.screen).toEqual({ name: "minehead" });
  });

  test("elsewhere no teleport is spent on it", async () => {
    const { why, input } = await open({ map: MUSHROOMS, teleport: COSTS });
    expect(why).toContain("there is no way");
    expect(input).toEqual([]);
  });
});

describe("the Emperor's banner", () => {
  const open = async (options: TownSimOptions) => {
    const sim = createTownSim(options);
    sim.deps.game.emperor = async () =>
      ({
        place: sim.state.screen?.name === "emperor" ? "banner" : "castle",
      }) as LiveEmperor;
    const error = await openBannerByData(sim.deps).catch((e: Error) => e);
    return { ...sim, error };
  };

  test("opens in front of the castle", async () => {
    const { error, state } = await open({ map: CASTLE, cameraX: 426 });
    expect(error).toBeUndefined();
    expect(state.screen).toEqual({ name: "emperor" });
  });

  test("elsewhere no teleport is spent on it", async () => {
    const { error, input } = await open({ map: MUSHROOMS, teleport: COSTS });
    expect((error as Error).message).toContain("no way to the Emperor's");
    expect(input).toEqual([]);
  });
});

describe("the trap drone", () => {
  const go = async (options: TownSimOptions) => {
    const sim = createTownSim({ ...options, walksMs: 50, now: Date.now });
    sim.deps.game.traps = async () =>
      ({
        panel: sim.state.screen?.name === "trap drone" ? "drone" : "none",
      }) as LiveTraps;
    const error = await toDrone({
      game: sim.deps.game,
      token: createCancellationToken(),
    }).catch((e: Error) => e);
    return { ...sim, error };
  };

  test("is reached from the lowest floor", async () => {
    const { error, state } = await go({ map: TOWN_3, isLow: true });
    expect(error).toBeUndefined();
    expect(state.screen).toEqual({ name: "trap drone" });
  });

  test("elsewhere no teleport is spent on it", async () => {
    const { error, input } = await go({ map: MUSHROOMS, teleport: COSTS });
    expect((error as Error).message).toContain("no way to the trap drone");
    expect(input).toEqual([]);
  });
});

describe("a class skill", () => {
  test("is opened from its own page", async () => {
    const { deps, state } = createTownSim({ map: MUSHROOMS });
    expect(
      await openSkill("compass", "ui/attacks/attack_compass", deps.game, "C")
    ).toBe(true);
    expect(state.screen?.name).toBe("compass");
  });

  test("the character does not have it: no input, and no images", async () => {
    const { deps, input } = createTownSim({ map: MUSHROOMS, skills: [[588]] });
    expect(
      await openSkill("grimoire", "ui/attacks/attack_grimoire", deps.game, "G")
    ).toBe(false);
    expect(input).toEqual([]);
  });
});
