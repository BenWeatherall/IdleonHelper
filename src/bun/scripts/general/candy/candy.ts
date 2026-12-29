import { delay, logger } from "../../../utils/index";
import { always, defineScript } from "../../define-script";
import { navigation } from "../../game-nav/index";
import { candyByData } from "./candy-by-data";
import { useCandy } from "./use-candy";

export default defineScript<[string]>({
  id: "general.candy.run",
  name: "Candy",
  startsOver: always,
  run: async ({ token, game, args: [candyType] }) => {
    if ((await game.bags()) !== null) {
      await candyByData({
        game,
        log: (level, msg) => logger[level](`candy: ${msg}`),
        wait: (ms) => delay(ms, token),
        now: Date.now,
        candyType,
        openItems: () => navigation.ui.toItems(game),
      });
      return;
    }
    await useCandy({
      token,
      game,
      candyType,
      openItems: async (game) => {
        if (await navigation.ui.toItems(game)) {
          return true;
        }
        throw new Error("The Items screen did not open");
      },
    });
  },
});
