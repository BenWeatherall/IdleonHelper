// The upgrading on a stand-in that takes clicks as the game's code does.

import { describe, expect, test } from "bun:test";
import type { Selections } from "@/types/alchemy";
import { alchemyOf } from "../../../game/alchemy";
import type { Game, Point, Target } from "../../../game/game";
import {
  ALCHEMY_PATH,
  ALCHEMY_UPGRADE_BUTTON,
} from "./alchemy-upgrade-constants";
import { nameInGame } from "./bubble-names";
import { upgradeByData } from "./upgrade-by-data";

const TITLE_BAR = 32;
const FEW: readonly [number, number][] = [
  [122, 262],
  [76, 224],
  [140, 189],
  [79, 142],
  [128, 92],
];
const NAMES = [
  ["ROID_RAGIN", "WARRIORS_RULE", "HEARTY_DIGGY"],
  ["SWIFT_STEPPIN", "ARCHER_OR_BUST"],
  ["STABLE_JENIUS", "MAGE_IS_BEST"],
  ["LOTTO", "LOADS", "STARTUE_EXP", "GIFT", "PROWESESSARY"],
];
NAMES[2]![7] = "COOKIN_ROADKILL";
NAMES[3]![8] = "GRIND_TIME";
const BUBBLES = 35;

type Options = {
  pages?: number[];
  /** Levels that can be paid for. */
  affords?: number;
  /** Levels for each click. */
  perClick?: number;
  locked?: string[];
  /** Clicks, counted from 1, that the game does not take. */
  loses?: number[];
  selected?: number;
  /** Where the bubble or UPGRADE is seen instead; null for not at all. */
  seesBubble?: (at: Point) => Point | null;
  seesUpgrade?: (at: Point) => Point | null;
  closedAfter?: number;
  silent?: boolean;
  /** After each click on UPGRADE the panel is not there for so long. */
  redrawsFor?: number;
};

const createSim = (options: Options = {}) => {
  let t = 0;
  let clicks = 0;
  let affords = options.affords ?? 1e9;
  let selected = options.selected ?? -1;
  let redrawnAt = 0;
  let panel = [0, 0];
  let chosen = [0, 0];
  let tab = 0;
  const pages = [...(options.pages ?? [0, 0, 0, 0]), 0];
  const nameOf = (c: number, i: number) => NAMES[c]![i] ?? `OTHER_${c}_${i}`;
  const levels = NAMES.map((_, c) =>
    Array.from({ length: BUBBLES }, (_, i) =>
      options.locked?.includes(nameOf(c, i)) ? 0 : 100
    )
  );
  const places = NAMES.map((_, c) =>
    Array.from({ length: BUBBLES }, (_, i) => {
      const [x, y] = FEW[i % 5]!;
      return [x + 184 * c, y];
    })
  );
  const did: string[] = [];

  /** The game's own rules (N.js), in its 960x540. */
  const take = ({ x, y: frameY }: Point) => {
    const y = frameY - TITLE_BAR;
    const isIn = (l: number, r: number, a: number, b: number) =>
      x > l && x < r && y > a && y < b;
    const [left, top] = panel as [number, number];
    const isOnPanel = selected !== -1 && isIn(left, left + 352, top, top + 224);
    if (selected !== -1 && isIn(600, 686, 12, 55)) {
      did.push("PAID WITH PARTICLES");
      return;
    }
    if (isIn(2, 329, 11, 56)) {
      tab = Math.min(Math.floor((x - 2) / 83), 3);
      selected = -1;
      did.push(tab === 0 ? "brewing" : "OTHER TAB");
      return;
    }
    if (isIn(700, 777, 10, 52)) {
      did.push("EXIT");
      return;
    }
    const inColumn = (x - 27) % 184;
    if (isIn(27, 619, 70, 146) && inColumn < 43) {
      const c = Math.floor((x - 27) / 184);
      const by = y < 108 ? 1 : -1;
      const to = pages[c]! + by;
      if (to >= 0 && to <= 6 && levels[c]![to * 5]! > 0) {
        pages[c] = to;
        selected = -1;
        did.push(`${by > 0 ? "up" : "down"} ${c}`);
      }
      return;
    }
    if (isOnPanel) {
      if (isIn(left + 254, left + 334, top + 160, top + 205)) {
        const [c, i] = chosen as [number, number];
        if (affords > 0) {
          affords--;
          levels[c]![i]! += options.perClick ?? 1;
          redrawnAt = t + (options.redrawsFor ?? 0);
        }
      }
      return;
    }
    const before = selected;
    selected = -1;
    let nearest = 50;
    for (let slot = 0; slot < 20; slot++) {
      const c = Math.floor(slot / 5);
      const i = (slot % 5) + 5 * pages[c]!;
      const [bx, by] = places[c]![i]! as [number, number];
      const away = Math.hypot(bx + 17 - x, by + 17 - y);
      if (levels[c]![i] !== 0 && away < nearest) {
        nearest = away;
        selected = slot;
        chosen = [c, i];
        const side = (slot < 10 ? 98 : 47) + 184 * c;
        panel = [
          side - 353 > 15 ? side - 353 : side + 96,
          Math.max(70, Math.min(219, by - 30)),
        ];
      }
    }
    if (selected === before) {
      selected = -1;
    }
    did.push(
      selected === -1 ? "nothing" : `open ${nameOf(chosen[0]!, chosen[1]!)}`
    );
  };

  const alchemy = () =>
    alchemyOf({
      menuType2: clicks >= (options.closedAfter ?? 1e9) ? 0 : 21,
      isShown: 1,
      tab,
      selected,
      panelOf: t < redrawnAt ? -1 : selected,
      isPanelShown: selected === -1 ? 0 : 1,
      panel,
      chosen,
      pages,
      levels,
      names: NAMES.map((_, c) =>
        Array.from({ length: BUBBLES }, (_, i) => nameOf(c, i))
      ),
      places,
    });

  const seen = ({ image }: Target): Point[] => {
    const at = alchemy()!;
    if (image === ALCHEMY_UPGRADE_BUTTON) {
      const point = at.chosen?.upgradeAt;
      const as = point && (options.seesUpgrade ?? ((p) => p))(point);
      return as ? [as] : [];
    }
    for (const [c, key] of (
      ["power", "quicc", "highIq", "kazam"] as const
    ).entries()) {
      const name = nameInGame(key, image);
      const cauldron = at.cauldrons[c]!;
      const bubble = cauldron.bubbles.find((one) => one.name === name);
      if (bubble && bubble.page === cauldron.page) {
        const as = (options.seesBubble ?? ((p) => p))(bubble.at);
        return as ? [as] : [];
      }
    }
    return [];
  };

  const game = {
    alchemy: async () => {
      t += 3;
      return options.silent ? null : alchemy();
    },
    waitFor: async (target: Target) => {
      t += 30;
      return seen(target).map((point) => ({ point, score: 1 }));
    },
    click: async (point: Point, { times = 1 } = {}) => {
      for (let i = 0; i < times; i++) {
        t += 10;
        clicks++;
        if (!options.loses?.includes(clicks)) {
          take(point);
        }
      }
    },
  } as unknown as Pick<Game, "alchemy" | "waitFor" | "click">;

  return {
    deps: {
      game,
      wait: async (ms: number) => {
        t += ms;
      },
      now: () => t,
    },
    did,
    clicksMade: () => clicks,
    levelOf: (name: string): number => {
      for (const [c, row] of levels.entries()) {
        const i = row.findIndex((_, index) => nameOf(c, index) === name);
        if (i !== -1) {
          return row[i]!;
        }
      }
      throw new Error(`No bubble ${name}`);
    },
  };
};

const pick = (some: Partial<Selections>): Selections => ({
  power: [],
  quicc: [],
  highIq: [],
  kazam: [],
  ...some,
});
const ROID = `${ALCHEMY_PATH}/power/roid_ragin`;
const WARRIORS = `${ALCHEMY_PATH}/power/warriors_rule`;
const ROADKILL = `${ALCHEMY_PATH}/high-iq/cookin_roadkill`;
const EXP = `${ALCHEMY_PATH}/kazam/bubble_exp`;

describe("upgrading bubbles by the game's state", () => {
  test("turns each cauldron to the bubble's page, and gives each 100 clicks", async () => {
    const sim = createSim({ pages: [2, 0, 0, 3] });

    await upgradeByData(
      sim.deps,
      pick({ power: [ROID, WARRIORS], highIq: [ROADKILL], kazam: [EXP] })
    );

    expect(sim.did).toEqual([
      "down 0",
      "down 0",
      "open ROID_RAGIN",
      "brewing",
      "open WARRIORS_RULE",
      "brewing",
      "up 2",
      "open COOKIN_ROADKILL",
      "brewing",
      "down 3",
      "down 3",
      "open GRIND_TIME",
      "brewing",
    ]);
    expect(
      ["ROID_RAGIN", "WARRIORS_RULE", "COOKIN_ROADKILL", "GRIND_TIME"].map(
        sim.levelOf
      )
    ).toEqual([200, 200, 200, 200]);
  });

  test("stops at two lots that give nothing, and is not a failure", async () => {
    const sim = createSim({ affords: 25 });

    await upgradeByData(sim.deps, pick({ power: [ROID] }));

    expect(sim.levelOf("ROID_RAGIN")).toBe(125);
    // The bubble, the tab, and four lots of 20.
    expect(sim.clicksMade()).toBe(82);
  });

  test("goes on after a lot that was lost whole", async () => {
    const sim = createSim({
      loses: Array.from({ length: 20 }, (_, i) => i + 2),
    });

    await upgradeByData(sim.deps, pick({ power: [ROID] }));

    expect(sim.levelOf("ROID_RAGIN")).toBe(180);
  });

  test("a click can give several levels, and the panel is drawn anew", async () => {
    const sim = createSim({ perClick: 3, redrawsFor: 600 });

    await upgradeByData(sim.deps, pick({ power: [ROID] }));

    expect(sim.levelOf("ROID_RAGIN")).toBe(400);
  });

  test("sends a lost click on an arrow, a bubble and the tab once more", async () => {
    const sim = createSim({ pages: [1, 0, 0, 0], loses: [1, 3, 105] });

    await upgradeByData(sim.deps, pick({ power: [ROID] }));

    expect(sim.did).toEqual(["down 0", "open ROID_RAGIN", "brewing"]);
    expect(sim.levelOf("ROID_RAGIN")).toBe(200);
  });

  test("closes a panel that is open at the start", async () => {
    const sim = createSim({ selected: 21 });

    await upgradeByData(sim.deps, pick({ power: [ROID] }));

    expect(sim.did).toEqual(["brewing", "open ROID_RAGIN", "brewing"]);
  });

  test("passes over a bubble that is locked", async () => {
    const sim = createSim({ locked: ["ROID_RAGIN"] });

    await upgradeByData(sim.deps, pick({ power: [ROID, WARRIORS] }));

    expect(sim.levelOf("ROID_RAGIN")).toBe(0);
    expect(sim.levelOf("WARRIORS_RULE")).toBe(200);
  });

  test.each([
    ["not at all", () => null],
    ["elsewhere", ({ x, y }: Point) => ({ x: x + 70, y })],
  ])("clicks no bubble that is seen %s, and says so", async (_, seesBubble) => {
    const sim = createSim({ seesBubble });

    await expect(
      upgradeByData(sim.deps, pick({ power: [ROID] }))
    ).rejects.toThrow("could not upgrade ROID RAGIN");
    expect(sim.clicksMade()).toBe(0);
  });

  test("clicks no UPGRADE that is not seen, and goes on to the next", async () => {
    let times = 0;
    const sim = createSim({
      seesUpgrade: (at) => (++times === 1 ? null : at),
    });

    await expect(
      upgradeByData(sim.deps, pick({ power: [ROID, WARRIORS] }))
    ).rejects.toThrow("could not upgrade ROID RAGIN");
    expect(sim.levelOf("ROID_RAGIN")).toBe(100);
    expect(sim.levelOf("WARRIORS_RULE")).toBe(200);
  });

  test("stops when Alchemy is closed, or the game is silent", async () => {
    const closed = createSim({ closedAfter: 21 });
    await expect(
      upgradeByData(closed.deps, pick({ power: [ROID] }))
    ).rejects.toThrow("no longer open");
    expect(closed.clicksMade()).toBe(21);

    await expect(
      upgradeByData(createSim({ silent: true }).deps, pick({ power: [ROID] }))
    ).rejects.toThrow("no longer tells");
  });

  test("never clicks a choice the game has no bubble for", async () => {
    const sim = createSim();

    await expect(
      upgradeByData(sim.deps, pick({ power: ["ui/none"] }))
    ).rejects.toThrow("no bubble for ui/none");
    expect(sim.clicksMade()).toBe(0);
  });
});
