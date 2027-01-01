// What closes the screen, on a stand-in for the game's own rule: Escape closes
// all that is open, and with nothing open it opens the game menu.

import { expect, test } from "bun:test";
import type { Game, OpenScreen } from "../../game/game";
import { createCancellationToken } from "../../utils/cancellation-token";
import { createFakeGame } from "../_shared/testing/fake-game";
import { closeMenu, Key } from "../keys";
import { closePanels, GAME_MENU } from "./world-map";

const createGame = (first: OpenScreen["name"], says: boolean) => {
  let shown = first;
  const sent: string[] = [];
  const fake = createFakeGame(({ image }) =>
    image === GAME_MENU.image && shown === "game menu"
      ? [{ x: 887, y: 327 }]
      : []
  );
  const game: Game = {
    ...fake.game,
    openScreen: async () => (says ? ({ name: shown } as OpenScreen) : null),
    click: async () => void sent.push("click"),
    key: async (key) => {
      sent.push(key === Key.ESCAPE ? "Escape" : "other key");
      shown = shown === "none" ? "game menu" : "none";
    },
  };
  return { game, sent, shown: () => shown };
};

const WAYS = {
  closeMenu: (game: Game) => closeMenu(game, createCancellationToken()),
  closePanels: (game: Game) =>
    closePanels(game, createCancellationToken(), () => {}),
};

test.each(["closeMenu", "closePanels"] as const)(
  "%s with nothing open sends nothing, so the game menu never shows",
  async (way) => {
    const { game, sent, shown } = createGame("none", true);
    await WAYS[way](game);
    expect({ sent, shown: shown() }).toEqual({ sent: [], shown: "none" });
  }
);

test.each([
  ["closeMenu", "research", true],
  ["closeMenu", "research", false],
  ["closePanels", "research", true],
  ["closePanels", "research", false],
  ["closePanels", "game menu", true],
] as const)("%s closes %s, told of it %s", async (way, first, says) => {
  const { game, sent, shown } = createGame(first, says);
  await WAYS[way](game);
  expect({ sent, shown: shown() }).toEqual({ sent: ["Escape"], shown: "none" });
});

test("closePanels, when it cannot be told, closes the menu that it opened", async () => {
  const { game, sent, shown } = createGame("none", false);
  await WAYS.closePanels(game);
  expect({ sent, shown: shown() }).toEqual({
    sent: ["Escape", "Escape"],
    shown: "none",
  });
});
