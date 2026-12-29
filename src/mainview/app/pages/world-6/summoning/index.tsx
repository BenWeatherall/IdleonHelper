import { useEffect, useState } from "react";
import { Block, BlockActions, PageHead, RunBtn } from "@/components/terminal";
import { rpc } from "@/lib/rpc";

const Summoning = () => {
  const [isDev, setIsDev] = useState(false);
  useEffect(() => {
    rpc.request
      .appIsDev()
      .then(setIsDev)
      .catch(() => setIsDev(false));
  }, []);

  return (
    <>
      <PageHead path="world-6 / summoning" title="summoning" />
      <div className="grid grid-cols-2 gap-2">
        <Block
          note="plays one match and leaves the chest to you. open the opponent's board in-game first. a loss uses up a match."
          tag="script"
          title="summoning.single"
        >
          <BlockActions>
            <RunBtn
              label="start autobattler"
              scriptId="world6.summoning.startAutobattler"
            />
          </BlockActions>
        </Block>
        <Block
          note="plays endless matches back-to-back, from wherever you are: it opens summoning itself, which may use a teleport. stops after a loss, since each one uses up a match."
          tag="script"
          title="summoning.endless"
        >
          <BlockActions>
            <RunBtn
              label="start endless autobattler"
              scriptId="world6.summoning.startEndlessAutobattler"
            />
          </BlockActions>
        </Block>
      </div>
      {isDev && (
        <Block
          note="visual probes for the board reader. dev-only."
          tag="debug"
          title="summoning.debug"
        >
          <div className="grid grid-cols-2 gap-2">
            <RunBtn
              label="debug - board range"
              scriptId="world6.summoning.debugBoardRange"
            />
            <RunBtn
              label="debug - board image"
              scriptId="world6.summoning.debugBoardImage"
            />
          </div>
        </Block>
      )}
    </>
  );
};

export default Summoning;
