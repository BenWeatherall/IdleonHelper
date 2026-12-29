import { expect, test } from "bun:test";
import type { OpenScreen } from "../../game/game";
import { mustBeOpen, otherScreen, waitUntilOpen } from "./ask-screen";

const saying = (...screens: (OpenScreen | null)[]) => {
  let asked = 0;
  return {
    openScreen: async () => screens[Math.min(asked++, screens.length - 1)]!,
  };
};

test("another screen is named; the right one and an unknown one are not", async () => {
  expect(await otherScreen(saying({ name: "items" }), "farming")).toBe("items");
  expect(await otherScreen(saying({ name: "farming" }), "farming")).toBeNull();
  expect(await otherScreen(saying(null), "farming")).toBeNull();
});

test("stops on another screen only", async () => {
  await mustBeOpen(saying({ name: "summoning" }), "summoning");
  await mustBeOpen(saying(null), "summoning");
  const stop = mustBeOpen(saying({ name: "none" }), "summoning");
  expect(await stop.catch(String)).toContain(
    "The summoning screen is not open"
  );
});

test("waits for a screen that opens late", async () => {
  const late = saying({ name: "none" }, { name: "none" }, { name: "compass" });
  expect(await waitUntilOpen(late, "compass")).toBe(true);
  expect(await waitUntilOpen(saying({ name: "none" }), "compass", 150)).toBe(
    false
  );
  expect(await waitUntilOpen(saying(null), "compass")).toBeNull();
});
