import type { CardDropRate } from "@/types/scripts";

export const measuredWords = (measured: CardDropRate | null): string => {
  if (measured === null) {
    return "not measured yet: a guess weighs the multi cards against the others.";
  }
  const time = new Date(measured.at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const part = measured.addedPart.toFixed(1);
  const farm = measured.farm
    ? `multikill tier ${measured.farm.tier}.`
    : "farming could not be measured there.";
  return `measured at ${time}: 1% multi is worth as much as +${part}% total drop rate. ${farm} measure again on another map, with another character or after large upgrades.`;
};
