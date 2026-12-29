// The read of the Compass, run on a stand-in for the game's engine.

import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { compassOf, type RawCompass, READ_COMPASS } from "./compass";

const read = (info: Record<number, unknown> = {}, change: object = {}) => {
  const script = {
    _GenINFO: Object.assign(
      [],
      { 0: -1, 1: 1, 3: 0, 4: [-186, -329], 5: [0, 0], 14: [0, 1] },
      info
    ),
  };
  const game = {
    engine: {
      gameAttributes: {
        h: {
          MenuType: 6,
          MenuType2: 76,
          Compass: [["1", 24, 0, 9]],
          CustomLists: {
            h: {
              CompassUpg: [
                ["A", "2", "1.10", "0", "1", "1", "0", "693", "540"],
                ["B", "30", "3.10", "0", "24", "1", "0", "581", "470"],
                ["C", "8", "1.10", "0", "9", "1", "0", "900", "600"],
              ],
            },
          },
          PixelHelperActor: Object.assign([], {
            26: {
              behaviors: { cache: { h: { ActorEvents_713: { script } } } },
            },
          }),
          ...change,
        },
      },
    },
  };
  return compassOf(
    JSON.parse(
      JSON.stringify(runInNewContext(`(${READ_COMPASS}).call(game)`, { game }))
    ) as RawCompass
  );
};

test("says where each upgrade lies, its level and whether it is unlocked", () => {
  const compass = read()!;
  expect(compass).toMatchObject({
    isOpen: true,
    isHeld: false,
    selected: null,
    upgradeButton: null,
  });
  expect(compass.nodes[0]).toEqual({
    level: 1,
    most: 1,
    isUnlocked: true,
    at: { x: 535, y: 271 },
  });
  expect(compass.nodes[2]).toMatchObject({ level: 0, isUnlocked: false });
});

test("the drag under way counts", () => {
  expect(read({ 3: 2, 5: [40, -10] })).toMatchObject({
    isHeld: true,
    nodes: [{ at: { x: 575, y: 261 } }, {}, {}],
  });
});

test("the panel lies right of its upgrade, or left where there is no room", () => {
  expect(read({ 0: 0 })!.upgradeButton).toEqual({
    left: 771,
    right: 883,
    top: 299,
    bottom: 349,
  });
  expect(read({ 0: 0, 4: [0, -329] })!.upgradeButton).toEqual({
    left: 566,
    right: 678,
    top: 299,
    bottom: 349,
  });
});

// The middle of the button's image, measured on Frames of 2026-12-28.
test.each([
  [535, 271, 827, 323],
  [538, 347, 439, 397],
  [624, 310, 525, 360],
  [537, 285, 829, 335],
  [274, 284, 566, 336],
])(
  "an upgrade at %i, %i has the button where the Frame shows it",
  (x, y, imageX, imageY) => {
    const { left, right, top, bottom } = read({
      0: 0,
      4: [x - 28 - 693, y - 60 - 540],
    })!.upgradeButton!;
    expect(Math.abs((left + right) / 2 - imageX)).toBeLessThanOrEqual(3);
    expect(Math.abs((top + bottom) / 2 - imageY)).toBeLessThanOrEqual(3);
  }
);

test("the button is not known at another zoom", () => {
  expect(read({ 0: 0, 1: 0.7 })!.upgradeButton).toBeNull();
});

test("not open: another screen, a panel over it, or never opened", () => {
  expect(read({}, { MenuType2: 71 })!.isOpen).toBe(false);
  expect(read({}, { MenuType: 1 })!.isOpen).toBe(false);
  expect(read({ 14: [] })!.isOpen).toBe(false);
});

test("cannot tell when a field is gone", () => {
  expect(read({ 4: undefined })).toBeNull();
  expect(read({}, { Compass: undefined })).toBeNull();
});
