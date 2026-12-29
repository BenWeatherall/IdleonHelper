import type { PickedCard } from "./pick-cards";

export const givesWords = (gives: PickedCard["gives"]): string => {
  if (gives === null) {
    return "fills a slot";
  }
  return `+${Number(gives.percent.toFixed(1))}%${gives.isMulti ? " multi" : ""}${gives.words ? ` ${gives.words}` : ""}`;
};
