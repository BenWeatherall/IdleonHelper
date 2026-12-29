import { Block, PageHead, RunBtn } from "@/components/terminal";

const StoreItems = () => (
  <>
    <PageHead path="general / store-items" title="store-items" />
    <Block
      note="opens storage from anywhere and stores the items and coins of the character in play. slots you locked in the bag stay."
      tag="script"
      title="store.run"
    >
      <RunBtn label="start store-items" scriptId="general.storeItems.run" />
    </Block>
  </>
);

export default StoreItems;
