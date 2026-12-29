import { useMainState } from "@/hooks/use-main-state";
import { useGameData } from "@/providers/game-data-provider";
import { type EmperorLineUp, planEmperor } from "@/shared/cards/emperor-plan";
import { missingFor } from "@/shared/cards/farm-goals";

const NAMES: Record<EmperorLineUp["goal"], string> = {
  "drop-rate": "drop rate",
  "boss-loot-hour": "drops per hour",
  "boss-damage": "boss damage",
};

export const durationWords = (seconds: number | null): string => {
  if (seconds === null) {
    return "not timed";
  }
  if (seconds < 60) {
    return `${Math.round(seconds)}s`;
  }
  const minutes = Math.round(seconds / 60);
  return minutes < 60
    ? `${minutes}m`
    : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

export const EmperorLineUps = ({ tries }: { tries: number }) => {
  const { cards: inventory } = useGameData();
  const rate = useMainState("cardDropRate");
  const fight = useMainState("emperorFight");
  const measure = rate && { ...rate, fight };
  const plan = inventory && planEmperor(inventory, measure, tries);

  if (!plan) {
    return (
      <p className="font-mono text-[11px] text-text-muted">
        {inventory
          ? `${missingFor("boss-damage", measure) ?? "no cards for this"} (card-presets page).`
          : "no cards in a cloudsave yet."}
      </p>
    );
  }
  const missing = missingFor("boss-loot-hour", measure);
  return (
    <div className="font-mono text-[11px]">
      <table className="text-left [&_td]:pr-5 [&_th]:pr-5 [&_th]:font-normal [&_th]:text-text-muted">
        <thead>
          <tr>
            <th>cards for</th>
            <th>loot per kill</th>
            <th>damage</th>
            <th>a fight</th>
            <th>all {tries} tries</th>
            <th>levels further</th>
          </tr>
        </thead>
        <tbody>
          {plan.map((row) => (
            <tr key={row.goal}>
              <td>{NAMES[row.goal]}</td>
              <td>{(row.loot * 100).toFixed(1)}%</td>
              <td>{row.damage.toFixed(2)}x</td>
              <td>{durationWords(row.fightSeconds)}</td>
              <td>{durationWords(row.allTriesSeconds)}</td>
              <td>{row.levels < 0.05 ? "-" : `+${row.levels.toFixed(1)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {missing ? <p className="mt-1.5 text-text-muted">{missing}.</p> : null}
    </div>
  );
};
