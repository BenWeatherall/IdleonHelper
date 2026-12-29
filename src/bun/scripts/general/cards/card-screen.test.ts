import {
  afterEach,
  describe,
  expect,
  mock,
  setSystemTime,
  test,
} from "bun:test";
import type { Point, Rect, Target } from "../../../game/game";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { clearPreset, equipCard, pickPreset } from "./card-screen";

mock.module("electrobun/bun", () => ({
  BuildConfig: {},
  PATHS: { RESOURCES_FOLDER: "resources" },
  Utils: { paths: { userData: "user-data" } },
}));
const { selectCardPreset } = await import("./card-select-preset");

const CARD: Point = { x: 480, y: 247 };
const SLOTS: Point[] = [363, 453].flatMap((y) =>
  [702, 770, 838, 906].map((x) => ({ x, y }))
);
const LOOK_MS = 500;

afterEach(() => {
  setSystemTime();
});

const isIn = ({ x, y }: Point, r: Rect) =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;

/**
 * The right side of the Cards screen: the presets and the equipped cards, or
 * a card's details over them. Each look takes 500 ms.
 */
const cardScreen = (options: {
  picked?: number;
  equipped?: number;
  details?: boolean;
  loses?: (click: number) => boolean;
  sets?: (target: Target) => Point[];
}) => {
  const state = {
    picked: options.picked ?? 1,
    equipped: options.equipped ?? 0,
    details: options.details ?? false,
    tab: "cards",
  };
  let now = Date.now();
  setSystemTime(now);
  const showsPresets = () => state.tab === "cards" && !state.details;
  const fake = createFakeGame((target) => {
    const preset = target.image.match(/card_preset_(\d)$/);
    if (preset) {
      return showsPresets()
        ? [{ x: 696 + (Number(preset[1]) - 1) * 36, y: 267 }]
        : [];
    }
    return options.sets?.(target) ?? [];
  });
  const { look, click } = fake.game;
  fake.game.look = (async (...args: Parameters<typeof look>) => {
    now += LOOK_MS;
    setSystemTime(now);
    return look(...args);
  }) as typeof look;
  fake.game.classify = async ({ regions }) =>
    regions.map((region) => ({
      image: null,
      score: 0,
      nonZeroPixels:
        showsPresets() &&
        (isIn({ x: 696 + (state.picked - 1) * 36, y: 267 }, region) ||
          SLOTS.slice(0, state.equipped).some((p) => isIn(p, region)))
          ? 500
          : 0,
    }));
  let clicks = 0;
  fake.game.click = async (point, clickOptions) => {
    await click(point, clickOptions);
    clicks++;
    if (options.loses?.(clicks)) {
      return;
    }
    if (point.y === 133) {
      const tab = point.x === 671 ? "cards" : "quests";
      // The Cards tab alone leaves the details where they are.
      state.details &&= tab === state.tab;
      state.tab = tab;
    } else if (point === CARD) {
      state.equipped += state.details ? 1 : 0;
      state.details = !state.details;
    } else if (point.y === 267 && showsPresets()) {
      state.picked = (point.x - 696) / 36 + 1;
    } else if (SLOTS.some((p) => p.x === point.x && p.y === point.y)) {
      state.equipped--;
    }
  };
  return { ...fake, state, clicks: () => clicks };
};

const token = () => createCancellationToken();

describe("pickPreset", () => {
  test("a preset that is highlighted is not clicked", async () => {
    const screen = cardScreen({ picked: 1 });
    await pickPreset(1, screen.game, token());
    expect(screen.clicks()).toBe(0);
  });

  test("a lost click is sent again", async () => {
    const screen = cardScreen({ picked: 4, loses: (click) => click === 1 });
    await pickPreset(1, screen.game, token());
    expect(screen.state.picked).toBe(1);
    expect(screen.clicks()).toBe(2);
  });

  test("a card's details over the presets are closed first", async () => {
    const screen = cardScreen({ picked: 4, details: true });
    await pickPreset(1, screen.game, token());
    expect(screen.state).toMatchObject({ picked: 1, details: false });
  });

  test("fails when the preset is never highlighted", async () => {
    const screen = cardScreen({ picked: 4, loses: () => true });
    await expect(pickPreset(1, screen.game, token())).rejects.toThrow(
      "Failed to pick preset slot 1"
    );
  });
});

describe("clearPreset", () => {
  test("clicks the cards that are there, and again the one that stayed", async () => {
    const screen = cardScreen({ equipped: 3, loses: (click) => click === 1 });
    await clearPreset(1, screen.game, token());
    expect(screen.state.equipped).toBe(0);
    expect(screen.clicks()).toBe(4);
  });

  test("clicks nothing while another preset is picked or details show", async () => {
    for (const options of [{ picked: 2 }, { details: true }]) {
      const screen = cardScreen({ equipped: 8, ...options });
      await expect(clearPreset(1, screen.game, token())).rejects.toThrow();
      expect(screen.clicks()).toBe(0);
    }
  });
});

describe("equipCard", () => {
  test("two clicks equip a card", async () => {
    const screen = cardScreen({ equipped: 2 });
    expect(await equipCard(CARD, 1, 2, screen.game, token())).toBe(true);
    expect(screen.state).toMatchObject({ equipped: 3, details: false });
    expect(screen.clicks()).toBe(2);
  });

  test("a lost click is sent again, whichever it is", async () => {
    for (const lost of [1, 2]) {
      const screen = cardScreen({ loses: (click) => click === lost });
      expect(await equipCard(CARD, 1, 0, screen.game, token())).toBe(true);
      expect(screen.state.equipped).toBe(1);
      expect(screen.clicks()).toBe(3);
    }
  });

  test("says so when the card never goes in", async () => {
    const screen = cardScreen({ loses: () => true });
    expect(await equipCard(CARD, 1, 0, screen.game, token())).toBe(false);
  });
});

describe("selectCardPreset", () => {
  test("an active set in another row does not count for this one", async () => {
    let isActive = false;
    const screen = cardScreen({
      sets: ({ image }) => {
        if (image.endsWith("cards_set_spirited")) {
          return [{ x: 292, y: 456 }];
        }
        if (image.endsWith("card_set_active")) {
          return [{ x: 335, y: isActive ? 453 : 361 }];
        }
        if (image.endsWith("card_set_equip")) {
          return [{ x: 335, y: isActive ? 361 : 453 }];
        }
        return image.endsWith("card_sets") ? [{ x: 57, y: 189 }] : [];
      },
    });
    const { click } = screen.game;
    screen.game.click = async (point, options) => {
      await click(point, options);
      isActive ||= point.x === 332 && point.y === 456;
    };
    expect(await selectCardPreset(1, token(), screen.game)).toBe(true);
    expect(isActive).toBe(true);
    // The Cards screen stays open.
    expect(screen.ops()).not.toContain("key");
  });
});
