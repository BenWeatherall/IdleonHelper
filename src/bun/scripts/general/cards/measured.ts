import type { FarmMeasure } from "../../../../shared/cards/farm-goals";
import { getState } from "../../../state-hub";

/** All that Runs measured for picking cards; null when none did. */
export const measuredFarming = (): FarmMeasure | null => {
  const rate = getState("cardDropRate");
  return rate && { ...rate, fight: getState("emperorFight") };
};
