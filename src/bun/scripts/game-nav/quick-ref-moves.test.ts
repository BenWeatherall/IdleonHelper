import { expect, test } from "bun:test";
import { QUICK_REF_BUTTON, quickRefPoint } from "./quick-ref-moves";

test("a button's point is the middle of the box the game takes a click in", () => {
  // floor((x - 399) / 108) + 5 * floor((y - 122) / 108), under a title bar of
  // 32: the game's own rule.
  const buttonAt = (x: number, y: number) =>
    Math.floor((x - 399) / 108) + 5 * Math.floor((y - 32 - 122) / 108);
  for (let button = 0; button < 14; button++) {
    const { x, y } = quickRefPoint(button);
    expect(buttonAt(x, y)).toBe(button);
    expect(buttonAt(x - 53, y - 53)).toBe(button);
    expect(buttonAt(x + 53, y + 53)).toBe(button);
  }
  // Clicked live, long before this rule was read.
  expect(quickRefPoint(QUICK_REF_BUTTON.construction)).toEqual({
    x: 777,
    y: 316,
  });
});
