// The read of the traps, run on a stand-in for the game's engine, and the
// places of the buttons beside the images found on recorded Frames.

import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import type { Box, LiveTraps, Point } from "./game";
import { type RawTraps, READ_TRAPS, trapsOf } from "./traps";

const trap = (elapsed: number, time: number) => [
  54,
  elapsed,
  elapsed,
  "Critter2",
  1,
  6,
  time,
  1,
  1,
];
const NONE = [-1, 0, 0, 0, 0, 0, 0, 0, 0];
const engine = () => ({
  cameraX: 345,
  cameraY: 10,
  engine: {
    gameAttributes: {
      h: {
        MenuType: 0,
        MenuType2: 41,
        OptionsListAccount: Object.assign([], { 47: 11 }),
        UserInfo: ["Me"],
        GetPlayersUsernames: ["Me", "Other"],
        PlacedTraps: [trap(3600, 3600), trap(10, 3600), NONE],
        PlayerDATABASE: {
          h: { Other: { h: { PldTraps: [trap(9, 3600), NONE] } } },
        },
        EquipmentOrder: [[], Object.assign([], { 4: "TrapBoxSet7" })],
        ItemDefinitionsGET: { h: { TrapBoxSet7: { h: { ID: 7 } } } },
        CustomLists: {
          h: {
            TrappingInfo: Array.from({ length: 12 }, () => []),
            TrapBoxInfo: [[[1200], ["3600"], [28800], [72000]]],
          },
        },
        PixelHelperActor: Object.assign([], {
          7: {
            behaviors: {
              cache: {
                h: {
                  ActorEvents_340: {
                    script: {
                      _GenINFO: Object.assign([], {
                        33: 0,
                        78: -1,
                        79: 754,
                        80: 101,
                        83: 1,
                      }),
                    },
                  },
                },
              },
            },
          },
          8: {
            behaviors: {
              cache: {
                h: {
                  ActorEvents_481: {
                    script: { _GenINFO: Object.assign([], { 52: 0 }) },
                  },
                },
              },
            },
          },
        }),
      },
    },
  },
});
const read = (game: object): RawTraps =>
  JSON.parse(
    JSON.stringify(
      runInNewContext(`(${READ_TRAPS}).call(game)`, { game, Object })
    )
  ) as RawTraps;

test("reads the panels and counts the traps, and no name leaves the page", () => {
  const raw = read(engine());
  expect(JSON.stringify(raw)).not.toMatch(/Me|Other/);
  expect(trapsOf(raw)).toMatchObject({
    panel: "drone",
    critter: null,
    unlocked: 11,
    character: 1,
    page: 0,
    lastPage: 6,
    seconds: [1200, 3600, 28800, 72000],
    isDeleting: false,
    placed: [2, 1],
    ready: 1,
  });
});

test("cannot tell when a field is gone", () => {
  const game = engine();
  const { PixelHelperActor: _, ...h } = game.engine.gameAttributes.h;
  expect(
    trapsOf(read({ ...game, engine: { gameAttributes: { h } } }))
  ).toBeNull();
});

const at = (change: Partial<RawTraps>): LiveTraps =>
  trapsOf({ ...read(engine()), ...change })!;

test.each([
  [0, 0, "none"],
  [0, 41, "drone"],
  [0, 25, "boxes"],
  [0, 32, "eagle eye"],
  [6, 32, "eagle eye"],
  [6, 0, "other"],
  [1, 0, "other"],
  [0, 28, "other"],
] as const)("MenuType %p and %p: %p", (menuType, menuType2, panel) => {
  expect(at({ menuType, menuType2 }).panel).toBe(panel);
});

const isOn = (box: Box | undefined, [x, y]: readonly [number, number]) =>
  box !== undefined &&
  x > box.left &&
  x < box.right &&
  y > box.top &&
  y < box.bottom;

test("the images of recorded Frames lie on the buttons: Eagle Eye and the boxes", () => {
  expect(isOn(at({ menuType2: 32 }).buttons.all, [677, 115])).toBe(true);
  const { back, next, timers } = at({ menuType2: 25 }).buttons;
  expect(isOn(back, [39, 101])).toBe(true);
  expect(isOn(next, [79, 101])).toBe(true);
  expect(
    timers.map((_, i) =>
      isOn(
        timers[i],
        (
          [
            [45, 165],
            [180, 165],
            [315, 165],
            [45, 220],
          ] as const
        )[i]!
      )
    )
  ).toEqual([true, true, true, true]);
});

test("the images of a recorded Frame lie on the buttons: the drone's panel", () => {
  // The camera of that Frame was not recorded: one is taken from Place Trap.
  const place: Point = { x: 503, y: 141 };
  const camera = { x: 754 + 94 - place.x, y: 101 + 17 + 32 - place.y };
  const { buttons } = at({ camera });
  expect(isOn(buttons.place, [503, 141])).toBe(true);
  expect(isOn(buttons.delete, [837, 141])).toBe(true);
  expect(isOn(buttons.back, [416, 100])).toBe(true);
  expect(isOn(buttons.next, [587, 100])).toBe(true);
  const xs = [421, 462, 503, 544, 585];
  const critters: [number, number][] = [
    ...xs.map((x): [number, number] => [x, 183]),
    ...xs.map((x): [number, number] => [x, 224]),
    [421, 265],
  ];
  expect(buttons.critters).toHaveLength(11);
  for (const [i, seen] of critters.entries()) {
    expect(buttons.critters.map((box) => isOn(box, seen)).indexOf(true)).toBe(
      i
    );
  }
});
