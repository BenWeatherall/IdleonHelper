import { Block, BlockActions, PageHead, RunBtn } from "@/components/terminal";
import { useMainState } from "@/hooks/use-main-state.ts";
import type { WeeklyBattlePlan } from "@/types/scripts";

const headline = ({ end, isAfterReset, trophies }: WeeklyBattlePlan) =>
  end === null
    ? "no more trophies to win today"
    : `${isAfterReset ? "after today's reset: " : ""}+${end.trophies - trophies} trophies, ${end.beaten} of 5 difficulties beaten`;

const WeeklyBattle = () => {
  const plan = useMainState("weeklyBattle");

  return (
    <>
      <PageHead path="world-2 / weekly-battle" title="weekly-battle" />
      <Block
        note="reads the battle from the game and works out the picks with the most trophies. clicks nothing."
        tag="data"
        title="best-picks"
      >
        {plan ? (
          <div className="flex flex-col gap-2 font-mono text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-foreground">
                {plan.boss}
              </span>
              <span className="text-text-dim">
                read at {new Date(plan.at).toLocaleTimeString()}
              </span>
            </div>
            <div className="text-text-dim">
              {plan.character > plan.characters
                ? "battle over"
                : `character ${plan.character} of ${plan.characters} is next`}
              {`, ${plan.beaten} difficulties beaten, ${plan.trophies} trophies`}
            </div>
            <div className="text-foreground">{headline(plan)}</div>
            <div className="text-[10px] leading-[1.6] text-text-muted">
              {plan.picks.map(({ character, choice, kind }, index) => (
                <div key={`${index}-${character}`}>
                  › character {character}: choice {choice} ({kind})
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="font-mono text-[11px] text-text-muted">
            not read yet
          </div>
        )}
        <BlockActions>
          <RunBtn label="find best picks" scriptId="world2.weeklyBattle.plan" />
        </BlockActions>
      </Block>
      <Block
        note="opens the battle from wherever you are, which may use a teleport, and makes the best picks from where it stands to its end. then it uses today's reset, if that gives more trophies, and plays again. picks cannot be taken back."
        tag="script"
        title="play-for-trophies"
      >
        <BlockActions>
          <RunBtn label="start" scriptId="world2.weeklyBattle.run" />
        </BlockActions>
      </Block>
    </>
  );
};

export default WeeklyBattle;
