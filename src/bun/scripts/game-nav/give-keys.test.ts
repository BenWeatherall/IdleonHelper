// Closing what is open while the game's page drops keys, on a stand-in for the
// game's own rules: a click gives the focus, CODEX takes the place of any
// screen or closes itself, Escape closes all or opens the game menu.

import { describe, expect, test } from "bun:test";
import type { Game, LiveWhereabouts, OpenScreen } from "../../game/game";
import { createCancellationToken } from "../../utils/cancellation-token";
import { BAR, createFakeGame } from "../_shared/testing/fake-game";
import { closeMenu, Key } from "../keys";
import { closePanels, GAME_MENU } from "./world-map";

type Shown = OpenScreen["name"] | "game menu" | "attacks";

const createGame = ({
  shown: first,
  takesKeys: keysAtFirst = false,
  says = true,
  losesClicks = 0,
  hidesBar = false,
}: {
  shown: Shown;
  takesKeys?: boolean;
  says?: boolean;
  losesClicks?: number;
  hidesBar?: boolean;
}) => {
  let shown = first;
  let takesKeys = keysAtFirst;
  let lost = 0;
  const input: string[] = [];
  const fake = createFakeGame(({ image }) => {
    if (image === GAME_MENU.image) {
      return shown === "game menu" ? [{ x: 887, y: 327 }] : [];
    }
    if (hidesBar) {
      return [];
    }
    if (image === "ui/codex") {
      return shown === "attacks" ? [] : [{ x: 714, y: 537 }];
    }
    return image === "ui/attacks/attacks" ? [{ x: 508, y: 539 }] : [];
  });
  const screenOf = (): OpenScreen | null => {
    switch (shown) {
      case "codex":
        return { name: "codex", isQuickRef: false };
      case "construction":
        return { name: "construction", tab: "cogs" };
      case "game menu":
      case "attacks":
        return null;
      default:
        return { name: shown };
    }
  };
  const game: Game = {
    ...fake.game,
    whereabouts: async (): Promise<LiveWhereabouts | null> =>
      says
        ? {
            map: 1,
            screen: screenOf(),
            isSettled: true,
            isChangingMap: false,
            takesKeys,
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
            quickRef: null,
            auto: "on",
            bar: BAR,
          }
        : null,
    click: async ({ x }) => {
      input.push(x === 714 ? "CODEX" : "ATTACKS");
      if (lost++ < losesClicks) {
        return;
      }
      takesKeys = true;
      if (x === 714) {
        shown = shown === "codex" ? "none" : "codex";
      } else {
        shown = "none";
      }
    },
    key: async (key) => {
      input.push(key === Key.ESCAPE ? "Escape" : "other key");
      if (takesKeys) {
        shown = shown === "none" ? "game menu" : "none";
      }
    },
  };
  return { game, input, shown: () => shown };
};

const close = async (options: Parameters<typeof createGame>[0]) => {
  const { game, input, shown } = createGame(options);
  await closeMenu(game, createCancellationToken(), () => {});
  return { input, shown: shown() };
};

describe("closeMenu while the game takes no keys", () => {
  test.each(["sushi station", "research", "construction", "items"] as const)(
    "%s: CODEX takes its place, and Escape closes that",
    async (shown) => {
      expect(await close({ shown })).toEqual({
        input: ["CODEX", "Escape"],
        shown: "none",
      });
    }
  );

  test("the Codex: its own button closes it, and no Escape opens the menu", async () => {
    expect(await close({ shown: "codex" })).toEqual({
      input: ["CODEX"],
      shown: "none",
    });
  });

  test("the attacks over CODEX are closed first", async () => {
    expect(await close({ shown: "attacks" })).toEqual({
      input: ["ATTACKS", "CODEX", "Escape"],
      shown: "none",
    });
  });

  test("CODEX not in view: the Escape alone, as before", async () => {
    expect(await close({ shown: "research", hidesBar: true })).toEqual({
      input: ["Escape"],
      shown: "research",
    });
  });
});

describe("closeMenu clicks nothing", () => {
  test("while the game takes keys", async () => {
    expect(await close({ shown: "research", takesKeys: true })).toEqual({
      input: ["Escape"],
      shown: "none",
    });
  });

  test("without the debug port", async () => {
    expect(await close({ shown: "research", says: false })).toEqual({
      input: ["Escape"],
      shown: "research",
    });
  });
});

describe("closePanels while the game takes no keys", () => {
  const closeAll = async (options: Parameters<typeof createGame>[0]) => {
    const { game, input, shown } = createGame(options);
    const lines: string[] = [];
    await closePanels(game, createCancellationToken(), (level, msg) =>
      lines.push(`${level}: ${msg}`)
    );
    return { input, shown: shown(), lines };
  };

  test("a feature's screen", async () => {
    const { input, shown, lines } = await closeAll({ shown: "sushi station" });
    expect(input).toEqual(["CODEX", "Escape"]);
    expect(shown).toBe("none");
    expect(lines).toEqual([
      "info: click CODEX: the game takes no keys until it is clicked",
    ]);
  });

  test("nothing open: the game takes keys after, and no menu is left", async () => {
    const { input, shown } = await closeAll({ shown: "none" });
    expect(input).toEqual(["CODEX", "Escape"]);
    expect(shown).toBe("none");
  });

  test("the game menu", async () => {
    const { input, shown } = await closeAll({ shown: "game menu" });
    expect(input).toEqual(["CODEX", "Escape"]);
    expect(shown).toBe("none");
  });

  test("a lost click on CODEX is sent again", async () => {
    const { input, shown } = await closeAll({
      shown: "research",
      losesClicks: 1,
    });
    expect(input).toEqual(["CODEX", "CODEX", "Escape"]);
    expect(shown).toBe("none");
  });
});
