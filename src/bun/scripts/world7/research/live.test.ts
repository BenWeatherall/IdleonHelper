import { describe, expect, test } from "bun:test";
import sampleSave from "../../../../../docs/game-data/sample-save.json";
import type { RawJson } from "../../../../types/raw-json";
import type { LiveResearch, Point } from "../../../game/game";
import type { SaveSnapshot } from "../../../save/save-holder";
import { SAVE_TRAVEL_MS } from "../../_shared/save-age";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { createBuyMemory } from "./buy-memory";
import { createLensMemory } from "./lens-memory";
import { createTripMemory } from "./memory";
import { type ResearchNow, researchNow } from "./research-now";
import { findDesk } from "./research-screen";
import { createShapeMemory } from "./shape-memory";
import { liveResearchOf } from "./testing/live-sim";

const SAVE = sampleSave as unknown as RawJson;
const START = 1_800_000_000_000;

const start = (screen: Partial<LiveResearch>, later: SaveSnapshot[] = []) => {
  const first: SaveSnapshot = {
    save: SAVE,
    lastUpdated: START,
    receivedAt: START,
    fromCache: false,
  };
  const { game } = createFakeGame();
  let clock = START + 60_000;
  const research = researchNow({
    game: { ...game, research: async () => liveResearchOf(SAVE, screen) },
    save: {
      latest: () => first,
      waitForNewer: async () => later.shift() ?? null,
    },
    now: () => clock++,
    log: () => {},
    memories: {
      trips: createTripMemory(),
      buys: createBuyMemory(),
      lenses: createLensMemory(),
      shapes: createShapeMemory(),
    },
  }) as ResearchNow;
  return research;
};

describe("Research by the game's own word", () => {
  test("takes the place of the Save, level and all", async () => {
    const { level } = start({}).account();
    const changed = JSON.parse(sampleSave.data.Research) as number[][];
    changed[0]![48] = 3;
    const research = start({
      research: changed,
      level: level + 1,
      offeredAgain: [7],
    });
    expect(research.account().squares[48]!.level).not.toBe(3);
    expect(await research.sync()).toBe(true);
    expect(research.isLive()).toBe(true);
    expect(research.account().squares[48]!.level).toBe(3);
    expect(research.account().level).toBe(level + 1);
    expect(research.layout().offeredAgain).toEqual([7]);
  });

  test("is not taken from another character", async () => {
    const { level } = start({}).account();
    for (const other of [level - 1, level + 6]) {
      const research = start({ level: other });
      expect(await research.sync()).toBe(false);
      expect(research.account().level).toBe(level);
    }
  });

  test("gives way to a Save from after it, and stays before one that may be older", async () => {
    const changed = JSON.parse(sampleSave.data.Research) as number[][];
    changed[0]![48] = 3;
    const saveAt = (at: number): SaveSnapshot => ({
      save: {
        ...SAVE,
        data: { ...SAVE.data, CloudsaveTimer: at, CurrentMap_2: 300 },
      } as unknown as RawJson,
      lastUpdated: at,
      receivedAt: at,
      fromCache: false,
    });
    const research = start({ research: changed }, [
      saveAt(START + 60_000 + SAVE_TRAVEL_MS / 2),
      saveAt(START + 120_000),
    ]);
    await research.sync();
    expect(await research.newer(0, 1000)).toBe(true);
    expect(research.saved().whereabouts.currentMap).toBe(300);
    expect(research.account().squares[48]!.level).toBe(3);
    expect(await research.newer(0, 1000)).toBe(true);
    expect(research.isLive()).toBe(false);
    expect(research.account().squares[48]!.level).not.toBe(3);
  });
});

describe("the desk", () => {
  const find = (desk: Point | null, lamp: Point | null) => {
    const { game } = createFakeGame(({ image }) =>
      image.endsWith("desk_left") && lamp ? [lamp] : []
    );
    return findDesk({
      ...game,
      research: async () => liveResearchOf(SAVE, { desk }),
    });
  };

  test("is where the images have it, near the game's own place", async () => {
    expect(await find({ x: 240, y: 170 }, { x: 204, y: 130 })).toEqual({
      x: 235,
      y: 160,
    });
  });

  test("is the game's own place when the character hides it", async () => {
    expect(await find({ x: 240, y: 170 }, null)).toEqual({ x: 240, y: 170 });
  });

  test("is not known out of view, or in two places", async () => {
    expect(await find({ x: -300, y: 170 }, { x: 204, y: 130 })).toBeNull();
    expect(await find({ x: 640, y: 170 }, { x: 204, y: 130 })).toBeNull();
  });
});
