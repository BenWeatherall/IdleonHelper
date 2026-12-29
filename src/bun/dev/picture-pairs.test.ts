import { describe, expect, test } from "bun:test";
import type { DrawnPicture, DrawnScreen } from "../game/drawn-pictures";
import {
  momentOf,
  pairPictures,
  screenKey,
  stillPictures,
  type Visit,
} from "./picture-pairs";

const picture = (
  name: string,
  x: number,
  y: number,
  more: Partial<DrawnPicture> = {}
): DrawnPicture => ({
  names: [name],
  x,
  y,
  width: 60,
  height: 54,
  alpha: 1,
  ...more,
});

const BAR = picture("bar", 0, 506, { width: 960, height: 66 });
const CODEX = picture("codex", 684, 512);
const sizes = new Map([["ui/codex", { width: 40, height: 40 }]]);

const visit = (
  pictures: DrawnPicture[],
  seen: { x: number; y: number }[],
  screen = "0/0"
): Visit => ({ screen, pictures, seen: { "ui/codex": seen } });

const at = { x: 714, y: 537 };
const pairOf = (visits: Visit[]) => pairPictures(visits, sizes).pairs[0];
const whyOf = (visits: Visit[]) => pairPictures(visits, sizes).unpaired[0]?.why;

describe("pairing", () => {
  test("three visits that agree make a pair with the smallest picture around", () => {
    const one = visit([BAR, CODEX], [at]);
    expect(pairOf([one, one, one])).toEqual({
      image: "ui/codex",
      screen: "0/0",
      name: "codex",
      offset: { x: 30, y: 25 },
      isPart: false,
      agree: 3,
      without: 0,
      verdict: "agreed",
    });
    expect(pairOf([one, one])?.verdict).toBe("few visits");
  });

  test("follows a picture that moves, and drops one that only lay there once", () => {
    const chance = picture("chance", 690, 515, { width: 45, height: 45 });
    const pair = pairOf([
      visit([CODEX, chance], [at]),
      visit([picture("codex", 84, 112), chance], [{ x: 114, y: 137 }]),
      visit([CODEX], [at]),
    ]);
    expect(pair).toMatchObject({ name: "codex", verdict: "agreed" });
  });

  test("a picture that was also there without the image is for review", () => {
    const one = visit([CODEX], [at]);
    expect(pairOf([one, one, one, visit([CODEX], [])])).toMatchObject({
      without: 1,
      verdict: "review",
    });
    // Half faded, the image cannot be seen on it.
    const fading = visit([picture("codex", 684, 512, { alpha: 0.5 })], []);
    expect(pairOf([one, one, one, fading])?.verdict).toBe("agreed");
  });

  test("a part of a larger picture says so, and is for review", () => {
    const one = visit([BAR], [at]);
    expect(pairOf([one, one, one])).toMatchObject({
      name: "bar",
      isPart: true,
      verdict: "review",
    });
  });

  test("screens are paired apart", () => {
    const other = picture("other", 684, 512);
    const { pairs } = pairPictures(
      [visit([CODEX], [at]), visit([other], [at], "3/0, tab 2")],
      sizes
    );
    expect(pairs.map(({ screen, name }) => [screen, name])).toEqual([
      ["0/0", "codex"],
      ["3/0, tab 2", "other"],
    ]);
  });

  test("says why there is no pair", () => {
    expect(whyOf([visit([], [at])])).toBe("on no named picture");
    expect(whyOf([visit([CODEX], [at, { x: 10, y: 10 }])])).toBe(
      "seen in several places at once"
    );
    expect(whyOf([visit([CODEX, picture("over", 684, 512)], [at])])).toBe(
      "on several alike: codex, over"
    );
    // The same name twice does not say which.
    expect(whyOf([visit([CODEX, picture("codex", 0, 0)], [at])])).toBe(
      "on no named picture"
    );
    expect(whyOf([visit([CODEX], [at]), visit([BAR], [at])])).toBe(
      "on no picture that was there each time"
    );
    expect(pairPictures([visit([CODEX], [])], sizes)).toEqual({
      pairs: [],
      unpaired: [],
    });
  });
});

const screen = (
  pictures: DrawnPicture[],
  fields: Partial<DrawnScreen["fields"]> = {}
): DrawnScreen => ({
  map: 300,
  pictures,
  fields: {
    scene: "uAquaaTown",
    menuType: 0,
    menuType2: 0,
    codexTab: 2,
    constructionTab: 1,
    ...fields,
  },
});

test("a screen's key has the tab only where it is that screen's", () => {
  expect(screenKey(screen([]))).toBe("0/0");
  expect(screenKey(screen([], { menuType: 3 }))).toBe("3/0, tab 2");
  expect(screenKey(screen([], { menuType2: 28 }))).toBe("0/28, tab 1");
  expect(screenKey(screen([], { menuType2: 102 }))).toBe("0/102");
});

test("what moved between two reads is left out, and is no new moment", () => {
  const before = screen([CODEX, picture("fish", 10, 10)]);
  const after = screen([CODEX, picture("fish", 14, 10)]);
  expect(stillPictures(before, after)).toEqual([CODEX]);
  expect(momentOf(after)).toBe(momentOf(before));
  expect(momentOf(screen([CODEX]))).not.toBe(momentOf(before));
});
