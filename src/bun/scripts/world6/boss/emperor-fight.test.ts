import { describe, expect, test } from "bun:test";
import type { Point } from "../../../game/game";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { ENTER_POINT, PORTAL_POINT } from "./constants";
import {
  enterFight,
  type FightDeps,
  leaveFight,
  readPlace,
  waitForKill,
} from "./emperor-fight";

type Screen = "castle" | "banner" | "fight" | "loading";
const SHOWS: Record<string, Screen> = {
  "world6/boss/hp_bar_face": "fight",
  "world6/boss/banner_header": "banner",
  "world6/boss/banner_top": "castle",
};

const setUp = (
  start: Screen,
  options: {
    /** What the bar says at each read; the last one stays. */
    hp?: string[];
    onClick?: (point: Point, clicks: number) => Screen | undefined;
    onWait?: (waits: number) => Screen | undefined;
  } = {}
) => {
  const state = { screen: start, clicks: 0, waits: 0, now: 0 };
  let reads = 0;
  const { game } = createFakeGame(({ image }) =>
    SHOWS[image] === state.screen ? [{ x: 1, y: 1 }] : []
  );
  game.click = async (point) => {
    state.clicks++;
    state.screen = options.onClick?.(point, state.clicks) ?? state.screen;
  };
  game.readText = async () => {
    const hp = options.hp ?? [""];
    const text =
      state.screen === "fight" ? hp[Math.min(reads++, hp.length - 1)]! : "";
    return { text, spans: [] } as never;
  };
  const deps: FightDeps = {
    game,
    wait: async (ms) => {
      state.now += Math.max(ms, 1);
      state.waits++;
      state.screen = options.onWait?.(state.waits) ?? state.screen;
    },
    now: () => state.now,
  };
  return { deps, state };
};

describe("enterFight", () => {
  test("is in when the HP bar shows, however long the map takes", async () => {
    const { deps, state } = setUp("banner", {
      onClick: () => "loading",
      onWait: (waits) => (waits > 100 ? "fight" : undefined),
    });
    await enterFight(deps);
    expect(state).toMatchObject({ screen: "fight", clicks: 1 });
  });

  test("a lost click is sent again", async () => {
    const { deps, state } = setUp("banner", {
      onClick: (point, clicks) =>
        point === ENTER_POINT && clicks === 2 ? "fight" : undefined,
    });
    await enterFight(deps);
    expect(state.clicks).toBe(2);
  });

  test("clicks nothing without the banner", async () => {
    const { deps, state } = setUp("castle");
    await expect(enterFight(deps)).rejects.toThrow("did not open");
    expect(state.clicks).toBe(0);
  });
});

describe("waitForKill", () => {
  test("only an HP of 0 is a kill", async () => {
    const { deps } = setUp("fight", {
      hp: ["???", "", "", "104B/893B", "10.4B/893B", "0/893B"],
    });
    // Five looks with him alive, then the first with 0.
    expect(await waitForKill(deps)).toBe(5 * 250);
  });

  test("a minute without anything to read is no kill", async () => {
    const { deps, state } = setUp("fight", {
      hp: [...Array.from({ length: 240 }, () => ""), "0/893B"],
    });
    await waitForKill(deps);
    expect(state.now).toBeGreaterThanOrEqual(60_000);
  });

  test("being back at the castle is no kill", async () => {
    const { deps } = setUp("fight", {
      onWait: (waits) => (waits === 5 ? "castle" : undefined),
    });
    await expect(waitForKill(deps)).rejects.toThrow("without a kill");
  });
});

describe("leaveFight", () => {
  test("clicks the portal until the fight is left", async () => {
    const { deps, state } = setUp("fight", {
      onClick: (point, clicks) =>
        point === PORTAL_POINT && clicks === 4 ? "castle" : undefined,
    });
    await leaveFight(deps);
    expect(state).toMatchObject({ screen: "castle", clicks: 4 });
  });

  test("says so when it stays in", async () => {
    const { deps } = setUp("fight");
    await expect(leaveFight(deps)).rejects.toThrow("not left");
  });
});

test("a map that is loading is no place", async () => {
  expect(await readPlace(setUp("loading").deps)).toBeNull();
});
