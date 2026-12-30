// Research as the game itself has it now (ADR 0123), in the shape the Save has
// it in. Null when the game does not tell: then the images and the Save do.

import {
  activeCharacterIndex,
  RESEARCH_SKILL,
} from "../../../../parsers/characters";
import { parseResearch } from "../../../../parsers/research";
import { readArray } from "../../../../parsers/save-values";
import type { RawJson } from "../../../../types/raw-json";
import type { ResearchData } from "../../../../types/research";
import type { Game, LiveResearch } from "../../../game/game";

const MISSES = 514;

export type LiveNow = {
  screen: LiveResearch;
  /** Only what the game's `Research` holds: no level, bonus or clock. */
  data: Pick<ResearchData, "squares" | "observations" | "lenses" | "shapes">;
};

/** Well under a millisecond's work. */
export const readLive = async (
  game: Pick<Game, "research">
): Promise<LiveNow | null> => {
  const screen = await game.research();
  const data =
    screen === null ? null : parseResearch({ Research: screen.research });
  return screen === null || data === null ? null : { screen, data };
};

const withValue = (list: unknown, index: number, value: number): unknown => {
  const values = readArray(list);
  return values === null ? list : Object.assign([], values, { [index]: value });
};

/** The Save with Research as the game has it now. */
export const withLive = (save: RawJson, live: LiveResearch): RawJson => {
  const { data } = save;
  const active = activeCharacterIndex(data);
  return {
    ...save,
    data: {
      ...data,
      Research: live.research,
      OptLacc: withValue(data.OptLacc, MISSES, live.misses),
      [`Lv0_${active}`]: withValue(
        data[`Lv0_${active}`],
        RESEARCH_SKILL,
        live.level
      ),
      [`Exp0_${active}`]: withValue(
        data[`Exp0_${active}`],
        RESEARCH_SKILL,
        live.exp
      ),
    } as unknown as RawJson["data"],
  };
};
