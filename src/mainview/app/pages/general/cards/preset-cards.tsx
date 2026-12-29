import type { CardPresetConfig } from "@/parsers/card-presets";
import { cardNamed } from "@/shared/cards/catalogue";
import {
  type FarmMeasure,
  isFarmGoal,
  missingFor,
} from "@/shared/cards/farm-goals";
import { givesWords } from "@/shared/cards/gives-words";
import type { CardInventory } from "@/shared/cards/inventory";
import { type CardGoalId, goalLabel, pickFor } from "@/shared/cards/pick-cards";

type PresetCardsProps = {
  /** What a Run measured; null when none did. */
  measured: FarmMeasure | null;
  config: CardPresetConfig | undefined;
  goal: CardGoalId | null;
  inventory: CardInventory | null;
};

type Row = { title: string; level: string; note: string };

const levelWords = (level: number | undefined): string =>
  level ? `level ${level}` : "not collected";

const fixedRows = (
  names: readonly string[],
  inventory: CardInventory | null
): Row[] =>
  names.map(cardNamed).map(({ id, title }) => ({
    title,
    level: inventory ? levelWords(inventory.levels[id]) : "level unknown",
    note: "",
  }));

export const PresetCards = ({
  measured,
  config,
  goal,
  inventory,
}: PresetCardsProps) => {
  const pick =
    goal && inventory
      ? pickFor(goal, inventory, config?.cards, measured)
      : null;
  const rows: Row[] = pick
    ? pick.cards.map(({ card, level, gives }) => ({
        title: card.title,
        level: levelWords(level),
        note: givesWords(gives),
      }))
    : fixedRows(config?.cards ?? [], inventory);
  if (goal && inventory && pick === null) {
    return (
      <p className="font-mono text-[11px] text-text-muted">
        {isFarmGoal(goal) ? missingFor(goal, measured) : "no cards for this"}.
      </p>
    );
  }

  return (
    <div className="font-mono text-[11px]">
      {goal && !inventory ? (
        <p className="mb-1.5 text-text-muted">
          no cards in a cloudsave yet, so the fixed cards are used.
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="text-text-muted">
          no cards for this preset. choose what to fill it with.
        </p>
      ) : (
        <ol>
          {rows.map(({ title, level, note }, i) => (
            <li className="grid grid-cols-[24px_200px_110px_1fr]" key={title}>
              <span className="text-text-muted">{i + 1}</span>
              <span>{title}</span>
              <span className="text-text-muted">{level}</span>
              <span>{note}</span>
            </li>
          ))}
        </ol>
      )}
      {pick && goal ? (
        <p className="mt-1.5 text-text-muted">
          {pick.set
            ? `card set: +${pick.set.percent}% ${pick.set.words ?? goalLabel(goal)}`
            : `no card set you have gives ${goalLabel(goal)}`}
          {pick.gain
            ? `. farms ${pick.gain.toFixed(2)}x of what no cards do.`
            : null}
        </p>
      ) : null}
    </div>
  );
};
