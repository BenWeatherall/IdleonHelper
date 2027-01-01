// The game menu and the AFK info, which opens from it. No button of the bar has
// a place for the menu in the game's data, so Escape opens it: with nothing else
// open it does that, by the game's code (docs/game-data/open-screen.md).

import type { LiveWhereabouts, Target } from "../../../game/game";
import { Key } from "../../keys";
import { SHOWS, TAKES_CLICKS_MS } from "../quick-ref-moves";
import { isOnMap, readUntil } from "../trip";
import type { WayIn } from "./way-in";

const AFK_INFO_BUTTON: Target = { image: "ui/menu/afk_info" };

const isMenu = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "game menu";
const isAfkInfo = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "afkInfo";

export const GAME_MENU: WayIn = {
  name: "the game menu",
  isThere: isMenu,
  from: "anywhere",
  steps: (deps) => [
    {
      name: "open the game menu",
      cost: (at) => (isOnMap(at) ? 1 : null),
      needs: { keys: true },
      after: (at) => ({ ...at, screen: { name: "game menu" } }),
      make: async () => {
        await deps.game.key(Key.ESCAPE);
        await readUntil(deps, (at) => !isOnMap(at), SHOWS.timeoutMs);
      },
    },
  ],
};

export const AFK_INFO: WayIn = {
  name: "the AFK info",
  isThere: isAfkInfo,
  from: "anywhere",
  passes: isMenu,
  steps: (deps) => [
    ...GAME_MENU.steps(deps),
    {
      name: "open the AFK info",
      cost: (at) => (isMenu(at) ? 1 : null),
      after: (at) => ({ ...at, screen: { name: "afkInfo" } }),
      make: async () => {
        await deps.wait(TAKES_CLICKS_MS);
        const [button] = await deps.game.waitFor(AFK_INFO_BUTTON, SHOWS);
        if (button === undefined) {
          deps.log("warn", "no click: the AFK info's button is not seen");
          return;
        }
        await deps.game.click(button.point);
        await readUntil(deps, isAfkInfo, SHOWS.timeoutMs);
      },
    },
  ],
};
