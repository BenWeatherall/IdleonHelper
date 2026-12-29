// The game's own word on Research, for the stand-ins for the game: what a Save
// of now would hold, with the screen's own fields.

import { activeCharacterIndex } from "../../../../../parsers/characters";
import { parseResearch } from "../../../../../parsers/research";
import { readArray } from "../../../../../parsers/save-values";
import type { RawJson } from "../../../../../types/raw-json";
import type { LiveResearch } from "../../../../game/game";

export const liveResearchOf = (
  save: RawJson,
  screen: Partial<LiveResearch>
): LiveResearch => {
  const { data } = save;
  const { rollsLeft, missesInARow } = parseResearch(save)!;
  const skill = (key: "Lv0" | "Exp0"): number =>
    Number(readArray(data[`${key}_${activeCharacterIndex(data)}`])![20]);
  return {
    isOpen: false,
    mode: screen.isOpen ? "grid" : null,
    square: null,
    shape: null,
    isHolding: false,
    offeredAgain: [],
    level: skill("Lv0"),
    exp: skill("Exp0"),
    misses: missesInARow ?? 0,
    rollsLeft: rollsLeft ?? 0,
    research: readArray(data.Research)!,
    sparkles: [],
    desk: null,
    ...screen,
  };
};
