// The read of the drawn pictures, run on a stand-in for the game's engine.

import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { type DrawnPicture, READ_PICTURES } from "./drawn-pictures";

type Part = {
  __alpha: number;
  __visible: boolean;
  __transform: { tx: number; ty: number; a: number; d: number };
  __bitmapData?: { width: number; height: number };
  __children?: Part[];
  img?: Part;
};

const part = (
  tx: number,
  ty: number,
  more: Partial<Part> & { scale?: number } = {}
): Part => {
  const { scale = 1, ...rest } = more;
  return {
    __alpha: 1,
    __visible: true,
    __transform: { tx, ty, a: scale, d: scale },
    ...rest,
  };
};

/** As the game keeps a picture: a wrapper with the bitmap in it. */
const wrapped = (tx: number, ty: number, more: Partial<Part> = {}): Part => {
  const img = part(0, 0, { __bitmapData: { width: 60, height: 54 } });
  return part(tx, ty, { __children: [img], img, ...more });
};

const actor = (script: object, more: object = {}) => ({
  dead: false,
  recycled: false,
  typeID: 672,
  behaviors: { cache: { h: { ActorEvents_29: { script } } } },
  ...more,
});

/** Nothing in it can be changed, and a call of a function of the game fails. */
const freeze = <T>(value: T): T => {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const one of Object.values(value)) {
      freeze(one);
    }
  }
  return value;
};

const read = (
  children: Part[],
  actors: unknown[]
): { map: number | null; pictures: DrawnPicture[] } => {
  const game = freeze({
    engine: {
      root: { __children: children },
      allActors: { mVals: actors },
      gameAttributes: { h: { CurrentMap: 300 } },
    },
  });
  // Strict, so that a write to the frozen game throws.
  return structuredClone(
    runInNewContext(`"use strict"; (${READ_PICTURES}).call(game)`, { game })
  ) as ReturnType<typeof read>;
};

test("names a picture by where the scripts keep it, and places it on the screen", () => {
  const codex = wrapped(684, 480);
  const listed = wrapped(10, 20);
  const layer = part(-100, -50, { __children: [listed], scale: 2 });
  const { map, pictures } = read(
    [codex, layer],
    [null, actor({ _UIbutton3: codex, _UIinventory: [0, [null, listed]] })]
  );
  expect(map).toBe(300);
  expect(pictures).toEqual([
    {
      names: ["ActorEvents_29._UIbutton3"],
      x: 684,
      y: 480,
      width: 60,
      height: 54,
      alpha: 1,
    },
    {
      names: ["ActorEvents_29._UIinventory[1][1]"],
      x: -80,
      y: -10,
      width: 120,
      height: 108,
      alpha: 1,
    },
  ]);
});

test("an object's own animation is named by its type", () => {
  const paper = part(5, 6, { __bitmapData: { width: 80, height: 50 } });
  const { pictures } = read(
    [paper],
    [actor({}, { currAnimation: paper, currAnimationName: "Research_Paper" })]
  );
  expect(pictures.map(({ names }) => names)).toEqual([
    ["Actor_672/Research_Paper"],
  ]);
});

test("leaves out what is hidden, faded out, kept but not drawn, or has no name", () => {
  const hidden = wrapped(0, 0, { __visible: false });
  const faded = wrapped(0, 0);
  const layer = part(0, 0, { __alpha: 0, __children: [faded] });
  const half = wrapped(0, 0, { __alpha: 0.5 });
  const { pictures } = read(
    [hidden, layer, half, wrapped(1, 1)],
    [
      actor({ a: hidden, b: faded, c: half, d: wrapped(2, 2) }),
      actor({ e: half }, { dead: true }),
    ]
  );
  expect(pictures.map(({ names, alpha }) => [names, alpha])).toEqual([
    [["ActorEvents_29.c"], 0.5],
  ]);
});

test("a script that holds itself does not trap the read", () => {
  const loop: unknown[] = [];
  loop.push(loop);
  expect(read([wrapped(0, 0)], [actor({ loop })]).pictures).toEqual([]);
});
