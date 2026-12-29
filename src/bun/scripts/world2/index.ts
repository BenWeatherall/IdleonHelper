import { alchemyUpgrade } from "./alchemy-upgrade/index";
import { weeklyBattlePlan, weeklyBattleRun } from "./weekly-battle";

export const world2Scripts = [
  weeklyBattlePlan,
  weeklyBattleRun,
  alchemyUpgrade,
];
