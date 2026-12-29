import { describe, expect, test } from "bun:test";
import {
  type CardInfo,
  CARD_SETS,
  CARDS,
} from "../../../../shared/cards/catalogue";
import {
  CARDS_TAB_AT,
  FILTERS_OUT_TAB,
  presetAt,
  QUESTS_TAB,
  setButtonAt,
  SETS_TAB,
} from "../../../game/cards";
import type { LiveCards, Point } from "../../../game/game";
import { createFakeGame } from "../../_shared/testing/fake-game";
import {
  applyCardsByData,
  type CardsDeps,
  openSetsByData,
  pickPresetByData,
  turnSetOnByData,
} from "./cards-by-data";
import { setOfImage } from "./set-images";

const BAR = 32;
/** The list as the game lays it out: rows 43 apart, categories 36 more. */
const ROWS: { height: number; cards: (CardInfo | undefined)[] }[] = [];
let height = 0;
for (let page = 0; page < 14; page++) {
  const cards = CARDS.filter((card) => card.page === page);
  for (let i = 0; i < cards.length; i += 8) {
    ROWS.push({ height, cards: cards.slice(i, i + 8) });
    height += 43;
  }
  height += 36;
}
/** Live: 2267 for the end of the list, so -1929. */
const LOWEST = -height + 338;

const isAt = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const card = (i: number) => CARDS[i]!;
const LAST = CARDS.at(-1)!;

type Options = {
  equipped?: (string | null)[];
  held?: string;
  hovered?: string;
  on?: number;
  panel?: LiveCards["panel"];
  setOn?: string | null;
  levels?: (set: number) => number;
  owns?: (id: string) => boolean;
  /** Inputs, counted from 1, that the game does not take. */
  loses?: number[];
  unseen?: string[];
};

/** The Cards screen, by the click rules of N.js. */
const open = ({
  equipped = [],
  held,
  hovered,
  on = 5,
  panel = "closed",
  setOn = null,
  levels = () => 1,
  owns = () => true,
  loses = [],
  unseen = [],
}: Options = {}) => {
  let t = 0;
  let isOpen = true;
  let scroll = 0;
  let setsPage = 0;
  let isHeld = held !== undefined;
  let chosen: string | null = held ?? hovered ?? null;
  let slots = Array.from({ length: 8 }, (_, i) => equipped[i] ?? null);
  const inputs: string[] = [];
  const corner = (row: number) => 157 + ROWS[row]!.height + scroll;
  const read = (): LiveCards => ({
    isOpen,
    presets: { on, count: 5 },
    equipped: [...slots],
    hasOverview: isOpen && chosen === null,
    chosen,
    isHeld,
    cards: ROWS.flatMap(({ cards }, row) =>
      cards.map((one, i) => ({
        id: one!.id,
        isOwned: owns(one!.id),
        at: { x: 418 + 31 * i, y: corner(row) + 14 + BAR },
      }))
    ),
    panel,
    setsPage,
    setOn,
    sets: CARD_SETS.map(({ bonus }, i) => ({ bonus, level: levels(i) })),
  });
  const take = (name: string, does: () => void) => {
    inputs.push(name);
    if (!loses.includes(inputs.length)) {
      does();
    }
  };
  const fake = createFakeGame(({ image }) => {
    if (unseen.includes(image)) {
      return [];
    }
    if (image.endsWith("/card_sets")) {
      return [SETS_TAB];
    }
    const preset = image.match(/card_preset_(\d)/);
    if (preset) {
      return chosen === null ? [presetAt(Number(preset[1]))] : [];
    }
    if (image.includes("cards_set_")) {
      const set = setOfImage(image);
      const { x, y } = setButtonAt(set);
      return Math.floor(set / 3) === setsPage ? [{ x: x - 40, y }] : [];
    }
    return read().cards.flatMap(({ id, at }) =>
      CARDS.find((one) => one.id === id)!.image === image &&
      at.y > 190 &&
      at.y < 480
        ? [at]
        : []
    );
  });
  const clickCard = (one: CardInfo) => {
    if (isHeld && chosen === one.id) {
      const at = slots.indexOf(one.id);
      const free = slots.indexOf(null);
      if (at >= 0) {
        slots[at] = null;
      } else if (free >= 0) {
        slots[free] = one.id;
      }
      isHeld = false;
      chosen = null;
    } else {
      isHeld = true;
      chosen = one.id;
    }
  };
  const click = async (to: Point) => {
    const { x } = to;
    const y = to.y - BAR;
    if (isAt(to, QUESTS_TAB)) {
      take("quests", () => {
        isOpen = false;
      });
    } else if (isAt(to, CARDS_TAB_AT)) {
      take("cards", () => {
        isOpen = true;
        isHeld = false;
        chosen = null;
      });
    } else if (x > 397 && x < 655 && y > 126 && y < 473) {
      const row = ROWS.findIndex((_, i) => Math.abs(corner(i) - y) <= 21);
      const one = ROWS[row]?.cards[Math.floor((x - 404) / 31)];
      if (!one) {
        throw new Error(`no card at ${x},${y}`);
      }
      take(one.name, () => clickCard(one));
    } else if (x > 665 && y > 207 && y < 266 && chosen === null) {
      const preset = Math.floor((x - 679) / 36) + 1;
      take(`preset ${preset}`, () => {
        on = preset;
        slots = slots.map(() => null);
      });
    } else if (x > 669 && x < 937 && y > 291 && y < 460) {
      if (chosen !== null) {
        throw new Error("clicked a card's details");
      }
      const slot = Math.floor((x - 669) / 68) + 4 * Math.floor((y - 291) / 90);
      take(`empty ${slot}`, () => {
        slots[slot] = null;
      });
    } else if (isAt(to, SETS_TAB) && panel === "closed") {
      take("sets", () => {
        panel = "sets";
      });
    } else if (isAt(to, FILTERS_OUT_TAB) && panel === "filters") {
      take("close filters", () => {
        panel = "closed";
      });
    } else if (panel === "sets" && y > 443 && y < 475) {
      const by = x > 310 ? 1 : -1;
      take(by > 0 ? "next" : "previous", () => {
        setsPage = Math.max(0, Math.min(4, setsPage + by));
      });
    } else if (panel === "sets" && x > 304 && x < 369) {
      const set = 3 * setsPage + Math.floor((y - 310) / 46);
      take(`set ${set}`, () => {
        const { bonus } = CARD_SETS[set]!;
        setOn = setOn === bonus ? null : bonus;
      });
    } else {
      throw new Error(`stray click at ${to.x},${to.y}`);
    }
  };
  const log: string[] = [];
  const deps: CardsDeps = {
    game: {
      ...fake.game,
      cards: async () => read(),
      click: click as typeof fake.game.click,
      drag: async (from: Point, to: Point) => {
        if (from.y - BAR <= 126 || from.y - BAR >= 473) {
          throw new Error("the list does not take a drag from there");
        }
        take("drag", () => {
          scroll = Math.max(LOWEST, Math.min(0, scroll + to.y - from.y));
        });
      },
      hover: async () => {
        if (!isHeld) {
          chosen = null;
        }
      },
    },
    log: (_, msg) => log.push(msg),
    wait: async (ms) => {
      t += ms;
    },
    now: () => t,
  };
  const withoutDrags = () => inputs.filter((name) => name !== "drag");
  return { deps, read, inputs, withoutDrags, log };
};

const messageOf = (run: Promise<unknown>) =>
  run.then(
    () => null,
    (error: Error) => error.message
  );

test("the list is as long as the live one", () => {
  expect(LOWEST).toBe(-1929);
});

describe("a preset's cards by the game's state", () => {
  const wanted = [LAST, card(0), card(100), card(33)];

  test("equips each card from anywhere in the list, in its slot", async () => {
    const screen = open();
    expect(await applyCardsByData(screen.deps, 5, wanted)).toEqual([]);
    expect(screen.read().equipped.slice(0, 5)).toEqual([
      ...wanted.map(({ id }) => id),
      null,
    ]);
    expect(screen.withoutDrags()).toEqual(
      wanted.flatMap(({ name }) => [name, name])
    );
  });

  test("every card of the list can be reached", async () => {
    for (let i = 0; i < CARDS.length; i += 8) {
      const cards = CARDS.slice(i, i + 8);
      const screen = open();
      expect(await applyCardsByData(screen.deps, 5, cards)).toEqual([]);
      expect(screen.read().equipped.filter(Boolean)).toEqual(
        cards.map(({ id }) => id)
      );
    }
  });

  test("sends nothing when the cards are in it", async () => {
    const screen = open({ equipped: wanted.map(({ id }) => id) });
    expect(await applyCardsByData(screen.deps, 5, wanted)).toEqual([]);
    expect(screen.inputs).toEqual([]);
  });

  test("changes only the slots that are wrong", async () => {
    const screen = open({
      equipped: [LAST.id, card(7).id, card(100).id, card(33).id, card(9).id],
    });
    await applyCardsByData(screen.deps, 5, wanted);
    expect(screen.withoutDrags()).toEqual([
      "empty 1",
      "empty 4",
      card(0).name,
      card(0).name,
    ]);
    expect(screen.read().equipped.slice(0, 5)).toEqual([
      ...wanted.map(({ id }) => id),
      null,
    ]);
  });

  test("clicks and drags that were lost are sent again", async () => {
    const screen = open({ loses: [1, 3, 5, 8, 12] });
    expect(await applyCardsByData(screen.deps, 5, wanted)).toEqual([]);
    expect(screen.read().equipped.slice(0, 4)).toEqual(
      wanted.map(({ id }) => id)
    );
  });

  test("leaves out a card that is not owned or not seen", async () => {
    const screen = open({
      owns: (id) => id !== card(0).id,
      unseen: [card(100).image],
    });
    expect(await applyCardsByData(screen.deps, 5, wanted)).toEqual([
      card(0).name,
      card(100).name,
    ]);
    expect(screen.withoutDrags()).not.toContain(card(0).name);
    expect(screen.withoutDrags()).not.toContain(card(100).name);
  });

  test("closes a card's details before a slot is clicked", async () => {
    const held = open({ equipped: [card(9).id], held: card(3).id });
    await applyCardsByData(held.deps, 5, wanted);
    expect(held.inputs.slice(0, 3)).toEqual(["quests", "cards", "empty 0"]);
    const hovered = open({ equipped: [card(9).id], hovered: card(3).id });
    await applyCardsByData(hovered.deps, 5, wanted);
    expect(hovered.inputs[0]).toBe("empty 0");
  });
});

describe("the presets by the game's state", () => {
  test("picks one, and leaves the one that is on", async () => {
    const screen = open({ on: 2, loses: [1] });
    await pickPresetByData(screen.deps, 4);
    expect(screen.inputs).toEqual(["preset 4", "preset 4"]);
    await pickPresetByData(screen.deps, 4);
    expect(screen.inputs).toHaveLength(2);
  });

  test("refuses a locked one, and one that is not seen", async () => {
    const screen = open({ unseen: ["ui/codex/cards/card_preset_2"] });
    expect(await messageOf(pickPresetByData(screen.deps, 6))).toContain(
      "locked"
    );
    expect(await messageOf(pickPresetByData(screen.deps, 2))).toContain(
      "not seen"
    );
    expect(screen.inputs).toEqual([]);
  });
});

describe("the card sets by the game's state", () => {
  const EVENTS = "ui/codex/cards/cards_set_events";

  test("opens the panel, turns to the set's page and turns it on", async () => {
    const screen = open({ loses: [3, 7] });
    expect(await turnSetOnByData(screen.deps, 13, EVENTS)).toBe(true);
    expect(screen.read().setOn).toBe(CARD_SETS[13]!.bonus);
    expect(screen.inputs).toEqual([
      "sets",
      ...Array.from({ length: 5 }, () => "next"),
      "set 13",
      "set 13",
    ]);
  });

  test("leaves a set that is on", async () => {
    const screen = open({ panel: "sets", setOn: CARD_SETS[13]!.bonus });
    expect(await turnSetOnByData(screen.deps, 13, EVENTS)).toBe(true);
    expect(screen.inputs).toEqual([]);
  });

  test("a set without a level is not clicked", async () => {
    const screen = open({ levels: () => 0 });
    expect(await turnSetOnByData(screen.deps, 13, EVENTS)).toBe(false);
    expect(screen.inputs).toEqual(["sets"]);
  });

  test("closes the filters first", async () => {
    const screen = open({ panel: "filters" });
    await openSetsByData(screen.deps);
    expect(screen.inputs).toEqual(["close filters", "sets"]);
  });

  test("each set with an image has the bonus its presets are for", () => {
    const bonus = (name: string) =>
      CARD_SETS[setOfImage(`ui/codex/cards/cards_set_${name}`)]!.bonus;
    expect(bonus("events")).toBe("{%_Drop_Rate");
    expect(bonus("bosses")).toBe("{%_Dmg,_Drop,_and_EXP");
    expect(bonus("spirited")).toBe("{%_Multikill_Per_Tier");
    expect(bonus("smolderin")).toBe("{%_Fight_AFK_Gain_Rate");
    expect(bonus("easy")).toBe("{%_Skill_Efficiency");
  });
});
