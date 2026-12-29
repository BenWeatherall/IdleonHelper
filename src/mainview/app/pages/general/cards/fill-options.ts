import type { CardPresetConfig } from "@/parsers/card-presets";
import { ALL_GOALS, goalLabel } from "@/shared/cards/pick-cards";

/** What a preset can be filled with, for the select. */
export const fillOptions = (config: CardPresetConfig | undefined) => [
  {
    value: "fixed",
    label: config?.cards ? "its fixed cards" : "nothing chosen",
  },
  ...ALL_GOALS.map((value) => ({
    value,
    label: `my best: ${goalLabel(value)}`,
  })),
];
