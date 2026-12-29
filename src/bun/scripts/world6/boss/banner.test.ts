import {
  afterEach,
  beforeEach,
  describe,
  expect,
  setSystemTime,
  test,
} from "bun:test";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { lowerShowdown, openBossBanner } from "./banner";
import { W6_BOSS_MATCHER as matcher } from "./constants";

const header = { image: "world6/boss/banner_header", matcher };
const banner = { image: "world6/boss/banner_top", matcher };

describe("openBossBanner", () => {
  test("is done when the header already shows", async () => {
    const fake = createFakeGame((t) =>
      t.image === header.image ? [{ x: 1, y: 1 }] : []
    );

    expect(await openBossBanner(fake.game)).toBe(true);
    expect(fake.calls).toEqual([
      { op: "look", targets: { header, banner }, options: undefined },
    ]);
  });

  test("clicks the banner seen on the first look, then waits for the header", async () => {
    let clicked = false;
    const fake = createFakeGame((t) => {
      if (t.image === banner.image) {
        return [{ x: 5, y: 6 }];
      }
      return clicked ? [{ x: 1, y: 1 }] : [];
    });
    const click = fake.game.click;
    fake.game.click = async (point, options) => {
      clicked = true;
      await click(point, options);
    };

    expect(await openBossBanner(fake.game)).toBe(true);
    expect(fake.ops()).toEqual(["look", "click", "waitFor"]);
    expect(fake.calls[1]).toEqual({
      op: "click",
      point: { x: 5, y: 6 },
      options: undefined,
    });
    expect(fake.calls[2]).toEqual({
      op: "waitFor",
      targets: { target: header },
      options: undefined,
    });
  });

  test("fails without clicking when neither shows", async () => {
    const fake = createFakeGame();

    expect(await openBossBanner(fake.game)).toBe(false);
    expect(fake.ops()).toEqual(["look"]);
  });
});

/** The banner's reset, as the game does it: one click asks, the next lowers. */
const bannerWith = (loses: (click: number) => boolean = () => false) => {
  const state = { showdown: 90, isAsking: false, clicks: 0 };
  const fake = createFakeGame(({ image }) => {
    const isShown =
      image === "world6/boss/banner_reset" ||
      image ===
        (state.isAsking
          ? "world6/boss/reset_again"
          : "world6/boss/attempts_left");
    return isShown ? [{ x: 52, y: 482 }] : [];
  });
  fake.game.click = async () => {
    state.clicks++;
    if (loses(state.clicks)) {
      return;
    }
    if (state.isAsking) {
      state.showdown--;
    }
    state.isAsking = !state.isAsking;
  };
  return { game: fake.game, state };
};
const noWait = async () => {
  now += 100;
  setSystemTime(now);
};
let now = 1_000_000;
beforeEach(() => {
  setSystemTime(now);
});
afterEach(() => {
  setSystemTime();
});

describe("lowerShowdown", () => {
  test("takes exactly one off", async () => {
    const { game, state } = bannerWith();
    expect(await lowerShowdown(game, noWait)).toBe(true);
    expect(state).toEqual({ showdown: 89, isAsking: false, clicks: 2 });
  });

  test.each([1, 2])("click %p is lost: still exactly one off", async (lost) => {
    const { game, state } = bannerWith((click) => click === lost);
    expect(await lowerShowdown(game, noWait)).toBe(true);
    expect(state.showdown).toBe(89);
  });

  test("a game that takes no click is not called lowered", async () => {
    const { game, state } = bannerWith(() => true);
    expect(await lowerShowdown(game, noWait)).toBe(false);
    expect(state.showdown).toBe(90);
  });

  test("the second click lost for good is not called lowered", async () => {
    const { game, state } = bannerWith((click) => click > 1);
    expect(await lowerShowdown(game, noWait)).toBe(false);
    expect(state.showdown).toBe(90);
  });
});
