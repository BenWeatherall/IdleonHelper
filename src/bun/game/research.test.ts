// The read of Research, run on a stand-in for the game's engine.

import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { type RawResearch, READ_RESEARCH, researchOf } from "./research";

const RESEARCH = [
  [0, 2],
  [-1, 1],
  [1, 0],
  [0.5, 0],
  [3, 0],
  [640, 117, 16, 0],
  [328, 128, 0, 0],
  [0, 81, 6, 0],
  [88],
];

const read = ({
  menuType2 = 96,
  map = 300,
  info = [0, 71, -1, -1, [], [], -1, 0, 0, -1, [], [0, 2, 1]] as unknown[],
  isDrawn = 1,
  research = RESEARCH as unknown[],
  /** The opacity of the panel of each sparkle on the map. */
  panels = [] as number[],
  hasScript = true,
} = {}) => {
  const script = { _GenINFO: info, _UIinventory17On: [isDrawn] };
  const actor = (animation: string, held: unknown[], isGone = false) => ({
    dead: isGone,
    recycled: false,
    getAnimation: () => animation,
    behaviors: {
      cache: { h: { ActorEvents_1: { script: { _PersonalLIST: held } } } },
    },
  });
  const engine = {
    gameAttributes: {
      h: {
        MenuType: 0,
        MenuType2: menuType2,
        CurrentMap: map,
        Lv0: Object.assign([], { 20: 63 }),
        Exp0: Object.assign([], { 20: 1_096_185_258.79 }),
        OptionsListAccount: Object.assign([], { 514: 15 }),
        Research: research,
        PixelHelperActor: Object.assign([], {
          27: {
            behaviors: {
              cache: { h: hasScript ? { ActorEvents_741: { script } } : {} },
            },
          },
        }),
      },
    },
    allActors: {
      mVals: [
        null,
        actor("Coin", [1]),
        actor("Obs", [{ __alpha: 1 }, 5], true),
        ...panels.map((__alpha, i) => actor("Obs", [{ __alpha }, 26 + i])),
      ],
    },
    regions: {
      mVals: [
        {
          ID: 18,
          realX: 600,
          realY: 300,
          regionWidth: 100,
          regionHeight: 60,
        },
      ],
    },
  };
  const raw = runInNewContext(`(${READ_RESEARCH})`).call({
    engine,
    cameraX: 400,
    cameraY: 100,
  }) as RawResearch;
  return researchOf(JSON.parse(JSON.stringify(raw)));
};

describe("the read of Research", () => {
  test("tells the open grid with its selected square", () => {
    expect(read()).toEqual({
      isOpen: true,
      mode: "grid",
      square: 71,
      shape: null,
      isHolding: false,
      offeredAgain: [1, 2],
      level: 63,
      exp: 1_096_185_258.79,
      misses: 15,
      rollsLeft: 6,
      research: RESEARCH,
      sparkles: [],
      desk: { x: 250, y: 262 },
    });
  });

  test("tells the shapes mode, and what the mouse holds", () => {
    const info = [1, -1, -1, 2, [], [], 2, 0, 0, -1, [], []];
    expect(read({ info })).toMatchObject({
      mode: "shapes",
      square: null,
      shape: 2,
      isHolding: true,
    });
  });

  test("tells no selection of a closed screen, nor of one not drawn", () => {
    for (const shut of [{ menuType2: 0 }, { isDrawn: 0 }]) {
      expect(read(shut)).toMatchObject({
        isOpen: false,
        mode: null,
        square: null,
      });
    }
  });

  test("tells the sparkles and which panel shows, off the town too", () => {
    expect(read({ map: 311, menuType2: 0, panels: [0, 1] })).toMatchObject({
      sparkles: [
        { observation: 26, isPanelShown: false },
        { observation: 27, isPanelShown: true },
      ],
      desk: null,
    });
  });

  test("null without the script, or a part of the data", () => {
    expect(read({ hasScript: false })).toBeNull();
    expect(read({ research: RESEARCH.slice(0, 7) })).toBeNull();
    expect(read({ research: RESEARCH.with(5, 3 as never) })).toBeNull();
  });
});
