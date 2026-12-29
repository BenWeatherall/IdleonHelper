import {
  afterEach,
  describe,
  expect,
  mock,
  setSystemTime,
  test,
} from "bun:test";
import type { CardDropRate } from "../../../../types/scripts";
import type { LiveAfkInfo, Point, Rect, TextRead } from "../../../game/game";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { noExit } from "../../define-script";

mock.module("electrobun/bun", () => ({
  BuildConfig: {},
  PATHS: { RESOURCES_FOLDER: "resources" },
  Utils: { paths: { userData: "user-data" } },
}));
const { default: measureDropRate } = await import("./card-measure-drop-rate");

afterEach(() => {
  setSystemTime();
});

const TALENTS: Point = { x: 650, y: 538 };
const MENU: Point = { x: 920, y: 538 };
const AFK_INFO: Point = { x: 880, y: 391 };
const isAt = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const iconX = (slot: number) => 696 + (slot - 1) * 36;

/** What each preset's cards give, the lines the panel shows for them, and what
 *  the AFK info showed with them in the live game on 2026-12-25. */
type Preset = {
  added: number;
  multi: number;
  lines: string[];
  afk: { gains: string; multikill: string; tier: string; damage: string[] };
};
const TIER_38 = ["?2.95M", "?2.75M", "?5.5M"];
const NONE = {
  gains: "?1241%",
  multikill: "???41771%",
  tier: "38x",
  damage: TIER_38,
};
const DAMAGE: Preset = {
  added: 0,
  multi: 0,
  lines: ["+71.7%TotalDamageMulti", "+284%TotalDamage"],
  afk: {
    ...NONE,
    multikill: "???42845%",
    tier: "39x",
    damage: ["?6.25M", "?5.5M", "?11M"],
  },
};
const DROPS: Preset = {
  added: 185.5,
  multi: 1.75,
  lines: [
    "+236%CrystalMobSpawnChance",
    "+1.7%DropRateMulti",
    "+185%TotalDropRate",
  ],
  afk: NONE,
};
const AWAY: Preset = {
  added: 0,
  multi: 0,
  lines: [
    "+56.8%FightingAFKgainrate",
    "+10.5%AllStat",
    "+138%Multikillpertier",
  ],
  afk: {
    gains: "?1301%",
    multikill: "???47024%",
    tier: "38x",
    damage: ["?2.96M", "?2.75M", "?5.5M"],
  },
};
const EMPTY: Preset = { added: 0, multi: 0, lines: [], afk: NONE };

/** The owner's account: an added part of 83.55 and the rest of the factors. */
const rateOf = ({ added, multi }: Preset): string =>
  `${(4.278 * (83.55 + added / 100) * (1 + multi / 100)).toFixed(2)}x`;

const afkText = ({ afk }: Preset, { x, y }: Rect): string => {
  if (y === 271) {
    return afk.gains;
  }
  if (y === 359) {
    return afk.multikill;
  }
  if (y === 429) {
    return afk.tier;
  }
  if (y === 389) {
    return afk.damage[0]!;
  }
  return afk.damage[x < 500 ? 1 : 2]!;
};

/** The game with five presets, the last two of seven locked. Any look or read
 *  takes 150 ms; `loses` drops the clicks it says yes to. */
const gameWith = (options: {
  presets: Preset[];
  picked: number;
  loses?: (click: number) => boolean;
  onStats?: () => void;
  stats?: (rate: string) => string;
  /** A map whose monster gives no multikill. */
  hasNoMultikill?: boolean;
  /** The AFK info by the game's own state; its picture reads as nothing. */
  live?: { activity?: string; isWorld7?: boolean };
}) => {
  const state = { picked: options.picked, screen: "cards" };
  const visited: number[] = [];
  let now = 1_000_000;
  let clicks = 0;
  setSystemTime(now);
  const tick = () => {
    now += 150;
    setSystemTime(now);
  };
  const seen = (image: string): Point[] => {
    if (image === "ui/codex") {
      return [{ x: 714, y: 538 }];
    }
    if (image.startsWith("ui/menu/")) {
      return state.screen === "menu" || state.screen === "afk"
        ? [AFK_INFO]
        : [];
    }
    if (state.screen !== "cards") {
      return [];
    }
    const slot = Number(image.match(/card_preset_(\d)$/)?.[1] ?? 0);
    if (slot > 0) {
      return slot <= options.presets.length ? [{ x: iconX(slot), y: 267 }] : [];
    }
    return [{ x: 335, y: 360 }];
  };
  const read = (region: Rect): string => {
    if (state.screen === "cards") {
      const line = (region.y - 154) / 19;
      return options.presets[state.picked - 1]!.lines[line] ?? "";
    }
    if (state.screen === "afk") {
      return options.hasNoMultikill || options.live
        ? "???"
        : afkText(options.presets[state.picked - 1]!, region);
    }
    if (state.screen !== "stats" || region.y !== 420) {
      return "???";
    }
    if (region.x === 190) {
      options.onStats?.();
      return "Dr?pRate:";
    }
    const rate = rateOf(options.presets[state.picked - 1]!);
    return options.stats?.(rate) ?? rate;
  };
  const fake = createFakeGame(
    ({ image }) => {
      tick();
      return seen(image);
    },
    undefined,
    ({ region }): TextRead => {
      tick();
      return { text: read(region), places: [] };
    }
  );
  fake.game.classify = async ({ regions }) =>
    regions.map((region) => ({
      label: null,
      scores: {},
      nonZeroPixels: region.x + 9 === iconX(state.picked) ? 300 : 0,
    })) as never;
  fake.game.click = async (point) => {
    tick();
    if (options.loses?.(clicks++)) {
      return;
    }
    if (isAt(point, TALENTS)) {
      state.screen = state.screen === "stats" ? "none" : "stats";
    } else if (isAt(point, MENU)) {
      state.screen = "menu";
    } else if (isAt(point, AFK_INFO)) {
      state.screen = state.screen === "menu" ? "afk" : "menu";
    } else if (state.screen === "cards" && point.y === 267) {
      state.picked = (point.x - 696) / 36 + 1;
      visited.push(state.picked);
    }
  };
  fake.game.clickWhenSeen = async ({ image }) => {
    tick();
    if (image === "ui/codex") {
      state.screen = "cards";
    }
    return { point: { x: 1, y: 1 }, score: 1 };
  };
  const { live } = options;
  if (live) {
    fake.game.afkInfo = async (): Promise<LiveAfkInfo> => {
      tick();
      const { activity = "FIGHTING" } = live;
      const { afk } = options.presets[state.picked - 1]!;
      const numberIn = (text: string) => Number(text.match(/[\d.]+/)![0]);
      const [damage, tierStart, nextTier] = afk.damage.map(
        (text) => numberIn(text) * 1e24
      ) as [number, number, number];
      const isOpen = state.screen === "afk";
      return {
        isOpen,
        activity,
        target: "Godshard Ore",
        numbers: isOpen
          ? {
              gains: numberIn(afk.gains),
              multikill: options.hasNoMultikill
                ? null
                : {
                    percent: numberIn(afk.multikill),
                    tier: numberIn(afk.tier),
                    damage,
                    tierStart,
                    nextTier: live.isWorld7 ? tierStart * 5 : nextTier,
                    parts: live.isWorld7
                      ? { base: 112.05, perTier: 112.9376 }
                      : null,
                  },
            }
          : null,
      };
    };
  }
  return { ...fake, state, visited };
};

const measureWith = (
  game: ReturnType<typeof gameWith>["game"],
  token = createCancellationToken()
) =>
  measureDropRate.run({
    token,
    game,
    save: { latest: () => null } as never,
    args: [],
    onExit: noExit,
  }) as Promise<CardDropRate>;

const FIVE = [AWAY, EMPTY, DROPS, DAMAGE, EMPTY];

describe("measuring drop rate", () => {
  test("compares two presets and turns the first one on again", async () => {
    const { game, state, visited } = gameWith({ presets: FIVE, picked: 4 });
    const part = await measureWith(game);
    expect(part.addedPart).toBeGreaterThan(82);
    expect(part.addedPart).toBeLessThan(85);
    expect(state.picked).toBe(4);
    expect(visited).toContain(3);
  });

  test("the farming comes from the same presets", async () => {
    const { game } = gameWith({ presets: FIVE, picked: 4 });
    const farm = (await measureWith(game)).farm!;
    expect(farm.tier).toBe(39);
    expect(farm.multikillPerTier).toBeCloseTo(1074, 0);
    expect(farm.multikillBase).toBeCloseTo(959, 0);
    expect(farm.afkPart!).toBeGreaterThan(11);
    expect(farm.afkPart!).toBeLessThan(12.5);
    expect(farm.damagePart!).toBeGreaterThan(11);
    expect(farm.damagePart!).toBeLessThan(13.5);
  });

  test("the farming by the game's own state, whatever the damage", async () => {
    const { game, state } = gameWith({
      presets: FIVE,
      picked: 4,
      live: {},
      loses: (click) => click % 9 === 0,
    });
    const farm = (await measureWith(game)).farm!;
    expect(farm.tier).toBe(39);
    expect(farm.multikillPerTier).toBeCloseTo(1074, 0);
    expect(farm.afkPart!).toBeGreaterThan(11);
    expect(farm.damagePart!).toBeGreaterThan(11);
    expect(farm.damagePart!).toBeLessThan(13.5);
    expect(state.picked).toBe(4);
  }, 20_000);

  test("World 7 is measured by the game's own parts of the multikill", async () => {
    const { game } = gameWith({
      presets: [DROPS, DAMAGE],
      picked: 1,
      live: { isWorld7: true },
    });
    const farm = (await measureWith(game)).farm!;
    expect(farm.tierStep).toBe(5);
    expect(farm.multikillBase).toBe(112.05);
    expect(farm.multikillPerTier).toBeCloseTo(989.88, 1);
  });

  test.each([
    { live: { activity: "MINING" }, hasNoMultikill: false },
    { live: {}, hasNoMultikill: true },
  ])("nothing to farm there keeps the drop rate: %p", async (options) => {
    const { game, state } = gameWith({
      presets: [DAMAGE, DROPS],
      picked: 1,
      ...options,
    });
    const part = await measureWith(game);
    expect(part.addedPart).toBeGreaterThan(82);
    expect(part.farm).toBeNull();
    expect(state.picked).toBe(1);
    // The AFK info is opened only for a character that fights.
    expect(state.screen).toBe(options.live.activity ? "stats" : "afk");
  });

  test("no multikill on the map leaves the drop rate measured", async () => {
    const { game, state } = gameWith({
      presets: [DAMAGE, DROPS],
      picked: 1,
      hasNoMultikill: true,
    });
    const part = await measureWith(game);
    expect(part.addedPart).toBeGreaterThan(82);
    expect(part.farm).toBeNull();
    expect(state.picked).toBe(1);
  }, 20_000);

  test("a preset without drop rate cards does when the one that is on has them", async () => {
    const { game, state } = gameWith({ presets: FIVE, picked: 3 });
    const part = await measureWith(game);
    expect(part.low).toBeLessThan(83.55);
    expect(part.high).toBeGreaterThan(83.55);
    expect(state.picked).toBe(3);
  });

  test("lost clicks are sent again", async () => {
    const { game, state } = gameWith({
      presets: [DAMAGE, DROPS],
      picked: 1,
      loses: (click) => click % 3 === 0,
    });
    const part = await measureWith(game);
    expect(part.addedPart).toBeGreaterThan(82);
    expect(part.farm?.tier).toBe(39);
    expect(state.picked).toBe(1);
  }, 20_000);

  test("presets that add the same say so, and the first one is on again", async () => {
    const { game, state } = gameWith({
      presets: [DAMAGE, EMPTY, DAMAGE],
      picked: 1,
    });
    await expect(measureWith(game)).rejects.toThrow("Total Drop Rate");
    expect(state.picked).toBe(1);
  });

  test("a drop rate that does not read fails, and the preset is on again", async () => {
    const { game, state } = gameWith({
      presets: FIVE,
      picked: 4,
      stats: (rate) => `?${rate}`,
    });
    await expect(measureWith(game)).rejects.toThrow("cannot be read");
    expect(state.picked).toBe(4);
  });

  test("a stop sends no click after it", async () => {
    const token = createCancellationToken();
    let atStop = -1;
    const fake = gameWith({
      presets: FIVE,
      picked: 4,
      onStats: () => {
        token.cancel();
        atStop = fake.visited.length;
      },
    });
    await measureWith(fake.game, token).catch(() => null);
    expect(atStop).toBeGreaterThan(0);
    expect(fake.visited).toHaveLength(atStop);
  });
});
