import { useEffect } from "react";
import {
  Block,
  BlockActions,
  Field,
  PageHead,
  RunBtn,
  TermSelect,
} from "@/components/terminal";
import { useMainState } from "@/hooks/use-main-state";
import { PRESET_CONFIGS } from "@/parsers/card-presets";
import { useGameData } from "@/providers/game-data-provider";
import { isFarmGoal } from "@/shared/cards/farm-goals";
import { isCardGoal } from "@/shared/cards/pick-cards";
import { useUiPrefsStore } from "@/store/ui-prefs.ts";
import { fillOptions } from "./fill-options";
import { measuredWords } from "./measured-words";
import { PresetCards } from "./preset-cards";

const DEFAULT_SLOT = "1";

const CardPresets = () => {
  const slot = useUiPrefsStore((s) => s.cards.slot);
  const goals = useUiPrefsStore((s) => s.cards.goals);
  const setCards = useUiPrefsStore((s) => s.setCards);
  const { cards: inventory } = useGameData();
  const measured = useMainState("cardDropRate");
  const fight = useMainState("emperorFight");

  useEffect(() => {
    if (!PRESET_CONFIGS.some((p) => String(p.slot) === slot)) {
      setCards({ slot: DEFAULT_SLOT });
    }
  }, [slot, setCards]);

  const options = PRESET_CONFIGS.map((p) => ({
    value: String(p.slot),
    label: `slot ${p.slot} · ${p.name}`,
  }));
  const slotNumber = Number(slot);
  const config = PRESET_CONFIGS.find((p) => p.slot === slotNumber);
  const fill = goals?.[slot] ?? config?.goal ?? "fixed";
  const goal = isCardGoal(fill) ? fill : null;

  return (
    <>
      <PageHead path="general / card-presets" title="card-presets" />
      <Block title="cards.config">
        <div className="flex flex-wrap gap-2.5">
          <Field label="preset-slot" width="w-[220px]">
            <TermSelect
              onChange={(v) => setCards({ slot: v })}
              options={options}
              value={slot}
            />
          </Field>
          <Field label="fill it with" width="w-[260px]">
            <TermSelect
              onChange={(v) =>
                setCards({
                  goals: { ...goals, [slot]: isCardGoal(v) ? v : "fixed" },
                })
              }
              options={fillOptions(config)}
              value={fill}
            />
          </Field>
        </div>
      </Block>
      <Block title="cards.line-up">
        <PresetCards
          config={config}
          goal={goal}
          inventory={inventory}
          measured={measured && { ...measured, fight }}
        />
      </Block>
      {goal === "drop-rate" || isFarmGoal(goal) ? (
        <Block
          note="switches through your presets and back, and reads your drop rate and AFK info with each. no card is moved. stand on the map you farm. needs two presets with different total drop rate cards."
          tag="script"
          title="cards.measure"
        >
          <p className="mb-1.5 font-mono text-[11px] text-text-muted">
            {measuredWords(measured)}
          </p>
          <BlockActions>
            <RunBtn
              getArgs={() => []}
              label="measure"
              scriptId="general.cardPresets.measureDropRate"
            />
          </BlockActions>
        </Block>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Block
          note="empties the preset on the active character and fills it with the cards above."
          tag="script"
          title="cards.apply"
        >
          <BlockActions>
            <RunBtn
              getArgs={() => [slotNumber, goal]}
              label="apply preset"
              scriptId="general.cardPresets.apply"
            />
          </BlockActions>
        </Block>
        <Block
          note="switches to the preset and turns its card set on, without changing its cards. leaves the cards screen open."
          tag="script"
          title="cards.select"
        >
          <BlockActions>
            <RunBtn
              getArgs={() => [slotNumber, goal]}
              label="select preset"
              scriptId="general.cardPresets.select"
            />
          </BlockActions>
        </Block>
      </div>
    </>
  );
};

export default CardPresets;
