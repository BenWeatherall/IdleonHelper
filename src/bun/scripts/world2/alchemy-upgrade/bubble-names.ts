// What the page's choices are called in the game. A choice is the path of a
// bubble's image; each was compared with the game's own picture of that bubble
// (docs/game-data/alchemy.md).

import { ALCHEMY_PATH, type CauldronKey } from "./alchemy-upgrade-constants";

const NAMES: Record<CauldronKey, Record<string, string>> = {
  power: {
    [`${ALCHEMY_PATH}/power/roid_ragin`]: "ROID_RAGIN",
    [`${ALCHEMY_PATH}/power/warriors_rule`]: "WARRIORS_RULE",
    [`${ALCHEMY_PATH}/power/hearty_diggy`]: "HEARTY_DIGGY",
  },
  quicc: {
    [`${ALCHEMY_PATH}/quicc/swift_steppin`]: "SWIFT_STEPPIN",
    [`${ALCHEMY_PATH}/quicc/archer_or_bust`]: "ARCHER_OR_BUST",
  },
  highIq: {
    [`${ALCHEMY_PATH}/high-iq/stable_jenius`]: "STABLE_JENIUS",
    [`${ALCHEMY_PATH}/high-iq/mage_is_best`]: "MAGE_IS_BEST",
    [`${ALCHEMY_PATH}/high-iq/cookin_roadkill`]: "COOKIN_ROADKILL",
  },
  kazam: {
    [`${ALCHEMY_PATH}/kazam/bubble_exp`]: "GRIND_TIME",
    [`${ALCHEMY_PATH}/kazam/startue_exp`]: "STARTUE_EXP",
    [`${ALCHEMY_PATH}/kazam/prowesessary`]: "PROWESESSARY",
  },
};

export const nameInGame = (
  cauldron: CauldronKey,
  image: string
): string | null => NAMES[cauldron][image] ?? null;
