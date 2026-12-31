// The travel helper on the Research sim's world map, which answers clicks as
// the game's code does (docs/game-data/world-map.md).

import { describe, expect, test } from "bun:test";
import { parseWhereabouts } from "@/parsers/whereabouts";
import sampleSave from "../../../../docs/game-data/sample-save.json";
import { GAME_MAPS, townOf, WORLDS } from "../../../shared/world-map/maps";
import type { RawJson } from "../../../types/raw-json";
import type { Whereabouts } from "../../../types/whereabouts";
import type { LiveWhereabouts, ReadTextRequest } from "../../game/game";
import {
  createSim,
  type SimOptions,
} from "../world7/research/testing/game-sim";
import { createTravel } from "./travel";
import { MAP_BUTTON } from "./world-map";

/** The known account: every world open. */
const SAVED = parseWhereabouts(sampleSave)!;
const TOWN = townOf(7);
const START = 305;

const setUp = (
  options: Partial<SimOptions> = {},
  whereabouts: Partial<Whereabouts> = {}
) => {
  const sim = createSim(
    { map: START, rolls: 0, missing: [], ...options },
    () => ({ data: {} }) as unknown as RawJson
  );
  const travel = createTravel(sim.deps, {
    ...SAVED,
    currentMap: sim.state.map,
    ...whereabouts,
  });
  /** As a player who looked at another world and closed the world map. */
  const browse = async (world: number) => {
    await sim.deps.game.clickWhenSeen(MAP_BUTTON);
    await sim.deps.game.click({ x: 38, y: 86 + (WORLDS - world) * 32 });
    await sim.deps.clearScreen();
  };
  return { ...sim, travel, browse };
};

describe("where the character is", () => {
  test("is the map the world map names as the current one", async () => {
    const { travel, state } = setUp({ map: 163 }, { currentMap: 12 });
    expect(await travel.whereAmI()).toBe(163);
    expect(state.teleportedTo).toEqual([]);
  });

  test("is told with one letter of the name unread", async () => {
    const run = setUp({ map: TOWN });
    const { readText } = run.deps.game;
    run.deps.game.readText = async (request: ReadTextRequest) => {
      const read = await readText(request);
      return { ...read, text: read.text.replace("Shimm", "Shim?") };
    };
    expect(await run.travel.whereAmI()).toBe(TOWN);
    expect(await run.travel.isOn(TOWN)).toBe("here");
  });

  test("is found under another world's town by selecting the Save's map", async () => {
    const { travel, browse, state } = setUp();
    await browse(4);
    expect(await travel.whereAmI()).toBe(START);
    expect(state.teleportedTo).toEqual([]);
  });

  test("is not made up when the Save's map is not it", async () => {
    const { travel, browse, state } = setUp({}, { currentMap: 312 });
    await browse(4);
    expect(await travel.whereAmI()).toBe("unknown");
    expect(state.teleportedTo).toEqual([]);
  });

  test("is not told by a world map that does not read", async () => {
    const run = setUp();
    run.deps.game.readText = async () => ({ text: "", places: [] });
    expect(await run.travel.whereAmI()).toBe("unread");
    expect(await run.travel.isOn(START)).toBe("unread");
  });
});

describe("where the game itself has the character", () => {
  /** The game's answers one after another; the last one stays. */
  const telling = (
    run: ReturnType<typeof setUp>,
    answers: (() => Partial<LiveWhereabouts> | null)[]
  ) => {
    let asked = 0;
    run.deps.game.whereabouts = async () => {
      const at = answers[Math.min(asked++, answers.length - 1)]!();
      return (
        at &&
        ({
          character: SAVED.character,
          isChangingMap: false,
          ...at,
        } as LiveWhereabouts)
      );
    };
    // The world map must not be needed.
    run.deps.game.readText = async () => ({ text: "", places: [] });
    return run;
  };

  test("a map change is waited for", async () => {
    const { travel } = telling(setUp(), [
      () => ({ map: START, isChangingMap: true }),
      () => ({ map: START, isChangingMap: true }),
      () => ({ map: 163 }),
    ]);
    expect(await travel.whereAmI()).toBe(163);
  });

  test("for another character than the Save's the world map tells", async () => {
    const run = setUp({ map: 163 }, { character: 2 });
    run.deps.game.whereabouts = async () =>
      ({ map: 12, character: 5, isChangingMap: false }) as LiveWhereabouts;
    expect(await run.travel.whereAmI()).toBe(163);
  });

  test("a TELEPORT that shows late has still arrived", async () => {
    const run = setUp();
    let looks = 0;
    run.deps.game.whereabouts = async () =>
      ({
        character: SAVED.character,
        map: run.state.map === START || ++looks < 4 ? START : run.state.map,
        isChangingMap: false,
      }) as LiveWhereabouts;
    expect(await run.travel.goTo(163)).toBe("arrived");
    expect(looks).toBeGreaterThan(3);
  });
});

describe("whether it is on a map", () => {
  test("is seen under another world's town too, with no TELEPORT", async () => {
    const { travel, browse, state } = setUp();
    await browse(4);
    expect(await travel.isOn(START)).toBe("here");
    await browse(4);
    expect(await travel.isOn(311)).toBe("elsewhere");
    await browse(4);
    expect(await travel.isOn(townOf(4))).toBe("elsewhere");
    expect(state.teleportedTo).toEqual([]);
  });
});

describe("a trip to a map", () => {
  test("teleports once and sees the character there", async () => {
    const { travel, state } = setUp();
    expect(await travel.goTo(163)).toBe("arrived");
    expect(state).toMatchObject({ map: 163, teleportedTo: [163] });
    expect(await travel.whereAmI()).toBe(163);
  });

  test("sends no TELEPORT when it stands there", async () => {
    const { travel, browse, state } = setUp({ map: TOWN });
    await browse(2);
    expect(await travel.goTo(TOWN)).toBe("here");
    expect(state.teleportedTo).toEqual([]);
  });

  test("ends on a map the world map does not select", async () => {
    const { travel, state, logs } = setUp({ closed: [312] });
    expect(await travel.goTo(312)).toBe("closed");
    expect(state.teleportedTo).toEqual([]);
    expect(logs).toEqual([]);
  });

  test("never goes to a map without a point", async () => {
    const { travel, state } = setUp();
    expect(GAME_MAPS.get(69)!.point).toBeNull();
    expect(travel.shouldReach(69)).toBe(false);
    expect(await travel.goTo(69)).toBe("closed");
    expect(state.teleportedTo).toEqual([]);
  });

  test("says when TELEPORT did nothing", async () => {
    const { travel, state } = setUp({ teleports: 0 });
    expect(await travel.goTo(163)).toBe("stayed");
    expect(state.map).toBe(START);
  });

  test.each([
    [{ carriesTeleportBane: true }, "Quest105"],
    [{ isInForm: true }, "form"],
  ])("sends no TELEPORT for a character with %p", async (given, said) => {
    const { travel, state, logs } = setUp({}, given);
    expect(travel.shouldReach(TOWN)).toBe(false);
    expect(await travel.goTo(TOWN)).toBe("forbidden");
    expect(await travel.goTo(START)).toBe("here");
    expect(state.teleportedTo).toEqual([]);
    expect(logs.join("\n")).toContain(said);
  });

  test("the Save's word on a closed map is only logged", async () => {
    const closedBySave = SAVED.killsLeft.map((portals, map) =>
      map === 311 ? [5] : portals
    );
    const { travel, logs } = setUp({}, { killsLeft: closedBySave });
    expect(travel.shouldReach(312)).toBe(false);
    expect(await travel.goTo(312)).toBe("arrived");
    expect(logs).toEqual([
      "info: the Save does not have Coralcave Perimeter open to the character: the world map says",
    ]);
  });
});
