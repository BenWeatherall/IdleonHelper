// The ways to the shared panels on a stand-in for the game's own rules: a
// button of the bar opens its panel or closes it, the Codex takes the place of
// any screen, and ATTACKS lies over the bar.

import { describe, expect, test } from "bun:test";
import type { Game, LiveWhereabouts, OpenScreen } from "../../game/game";
import { BAR, createFakeGame } from "../_shared/testing/fake-game";
import { navigation } from "./index";
import type { Destination } from "./location/graph";
import { openByData } from "./open-by-data";
import { openPlayers } from "./players";

type Options = {
  screen?: OpenScreen | null;
  says?: boolean;
  losesClicks?: number;
  /** The images are seen this far from where the game has the buttons. */
  imagesOff?: number;
  /** The panel's own image is never seen. */
  hidesPanel?: boolean;
};

const createGame = ({
  screen: first = { name: "none" },
  says = true,
  losesClicks = 0,
  imagesOff = 0,
  hidesPanel = false,
}: Options = {}) => {
  let screen = first;
  let clicks = 0;
  const input: string[] = [];
  const named = (name: string) => screen?.name === name;
  const isTab = (tab: "isQuickRef" | "isCards") =>
    screen?.name === "codex" && screen[tab] === true;
  const PANEL_IMAGES: Record<string, () => boolean> = {
    "ui/items/lock": () => named("items"),
    "ui/map/world_1": () => named("map"),
    "ui/players/player_menu_and_cloudsave": () => named("players"),
    "ui/codex/guild": () => named("codex"),
    "ui/codex/quik-ref/storage/storage": () => isTab("isQuickRef"),
    "ui/codex/cards/card_sets": () => isTab("isCards"),
    "ui/codex/quik-ref/storage/deposit_cash": () => named("storage"),
    "ui/map/world-2/alchemy/exit": () => named("alchemy"),
  };
  const BUTTON_IMAGES = {
    "ui/items": BAR.items!,
    "ui/codex": BAR.codex!,
    "ui/map": BAR.map!,
    "ui/players": BAR.players!,
  };
  const fake = createFakeGame(({ image }) => {
    const isPanel = PANEL_IMAGES[image];
    if (isPanel) {
      return isPanel() && !hidesPanel ? [{ x: 1, y: 1 }] : [];
    }
    if (image === "ui/attacks/attacks") {
      return [BAR.attacks!];
    }
    const button = BUTTON_IMAGES[image as keyof typeof BUTTON_IMAGES];
    return button && !named("attacks")
      ? [{ x: button.x + imagesOff, y: button.y }]
      : [];
  });
  const toggle = (name: "items" | "map" | "players") => {
    screen = { name: named(name) ? "none" : name };
  };
  const press = (x: number, y: number) => {
    if (x === BAR.attacks!.x && y === BAR.attacks!.y) {
      screen = { name: named("attacks") ? "none" : "attacks" };
    } else if (named("attacks")) {
      return;
    } else if (x === BAR.items!.x && y > 500) {
      toggle("items");
    } else if (x === BAR.map!.x && y > 500) {
      toggle("map");
    } else if (x === BAR.players!.x && y > 500) {
      toggle("players");
    } else if (x === BAR.codex!.x && y > 500) {
      screen = named("codex")
        ? { name: "none" }
        : { name: "codex", isQuickRef: false };
    } else if (screen?.name === "codex" && y === 132) {
      screen =
        x === 593
          ? { name: "codex", isQuickRef: true }
          : { name: "codex", isQuickRef: false, isCards: true };
    } else if (isTab("isQuickRef")) {
      screen = { name: y > 300 ? "alchemy" : "storage" };
    }
  };
  const game: Game = {
    ...fake.game,
    whereabouts: async (): Promise<LiveWhereabouts | null> =>
      says
        ? {
            map: 1,
            screen,
            isSettled: true,
            isChangingMap: false,
            teleport: {
              left: 0,
              companion: 0,
              townsFree: false,
              freeMaps: [],
              isDeadly: false,
            },
            stationButton: null,
            farm: null,
            summoningTable: null,
            weeklyBoss: null,
            mineheadButton: null,
            desk: null,
            banner: null,
            drone: null,
            attackBar: null,
            trader: null,
            quickRef: isTab("isQuickRef") ? [1, 5] : null,
            auto: "on",
            bar: BAR,
          }
        : null,
    key: async () => {
      input.push("Escape");
      screen = { name: "none" };
    },
    click: async ({ x, y }) => {
      input.push(`${x},${y}`);
      if (clicks++ >= losesClicks) {
        press(x, y);
      }
    },
    clickWhenSeen: async (target) => {
      const [seen] = await fake.game.look(target);
      if (seen) {
        input.push(`by image ${target.image}`);
        press(seen.point.x, seen.point.y);
      }
      return seen ?? null;
    },
  };
  return { game, input, screen: () => screen };
};

const ITEMS = "584,539";
const CODEX = "714,539";

describe("openByData", () => {
  test.each([
    ["items", [ITEMS]],
    ["map", ["779,539"]],
    ["players", ["855,539"]],
    ["codex", [CODEX]],
    ["cards", [CODEX, "671,132"]],
    ["quick ref", [CODEX, "593,132"]],
    ["storage", [CODEX, "593,132", "561,208"]],
    ["alchemy", [CODEX, "593,132", "453,316"]],
  ] as [Destination, string[]][])("%s from the map", async (panel, input) => {
    const sim = createGame();
    expect(await openByData(sim.game, panel)).toBe("there");
    expect(sim.input).toEqual(input);
  });

  test("open already: nothing is clicked, which would close it", async () => {
    const sim = createGame({ screen: { name: "items" } });
    expect(await openByData(sim.game, "items")).toBe("there");
    expect(sim.input).toEqual([]);
  });

  test("from another screen: it is closed first", async () => {
    const sim = createGame({ screen: { name: "research" } });
    expect(await openByData(sim.game, "storage")).toBe("there");
    expect(sim.input).toEqual(["Escape", CODEX, "593,132", "561,208"]);
  });

  test("ATTACKS lies over the bar: it is closed first", async () => {
    const sim = createGame({ screen: { name: "attacks" } });
    expect(await openByData(sim.game, "items")).toBe("there");
    expect(sim.input).toEqual(["508,539", ITEMS]);
  });

  test("a lost click is sent again", async () => {
    const sim = createGame({ losesClicks: 1 });
    expect(await openByData(sim.game, "items")).toBe("there");
    expect(sim.input).toEqual([ITEMS, ITEMS]);
  });

  test("the image is elsewhere: nothing is clicked", async () => {
    const sim = createGame({ imagesOff: 60 });
    expect(await openByData(sim.game, "items")).toBe("failed");
    expect(sim.input).toEqual([]);
  });

  test("the game stops answering on the way: the images go on soon", async () => {
    const sim = createGame();
    const { whereabouts } = sim.game;
    sim.game.whereabouts = async () =>
      sim.input.length > 0 ? null : whereabouts();
    const from = performance.now();
    expect(await openByData(sim.game, "items")).toBe("cannot tell");
    expect(performance.now() - from).toBeLessThan(10_000);
  }, 12_000);

  test.each([
    ["without the debug port", { says: false }],
    ["from a screen that is not known", { screen: null }],
  ])("cannot tell: %s", async (_, options) => {
    const sim = createGame(options);
    expect(await openByData(sim.game, "storage")).toBe("cannot tell");
    expect(sim.input).toEqual([]);
  });
});

describe("the navigation of the Scripts", () => {
  test.each([
    ["Items", navigation.ui.toItems, "items"],
    ["Players", openPlayers, "players"],
    ["Storage", navigation.quickRef.toStorage, "storage"],
    ["Cards", navigation.codex.toCards, "codex"],
  ] as const)("%s opens by the data", async (_, open, name) => {
    const sim = createGame();
    expect(await open(sim.game)).toBe(true);
    expect(sim.screen()?.name).toBe(name);
    expect(sim.input.join()).not.toContain("by image");
  });

  test("without the debug port: by the images, as before", async () => {
    const sim = createGame({ says: false });
    expect(await navigation.ui.toItems(sim.game)).toBe(true);
    expect(sim.input).toEqual(["by image ui/items"]);
  });

  test("the game and the image disagree on it being open: no second click", async () => {
    const sim = createGame({ hidesPanel: true });
    expect(await navigation.ui.toItems(sim.game)).toBe(false);
    expect(sim.input).toEqual([ITEMS]);
  });
});
