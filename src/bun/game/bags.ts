// The bag and Storage, asked of the game itself (ADR 0080). Read over the debug
// port, and only read: see debug-port.ts. What each field is, and where the
// numbers come from: docs/game-data/bags.md.

import type { ItemSlot, LiveBags, Point } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
const BAG = 1;
const STORAGE = 6;
export const BAG_PAGE = 16;
export const STORAGE_PAGE = 24;
/** The box that asks how many to take is open for a stack of Storage. */
const SPLITS = 3;

/** Where the game takes a click on a slot. */
const BAG_SLOTS = { left: 640, top: 135, size: 74, columns: 4 };
const STORAGE_SLOTS = { left: 154, top: 135, size: 74, columns: 6 };

/** The OK of the box: a drag from it takes the items along. */
export const SPLIT_OK: Point = { x: 549, y: 216 + TITLE_BAR };
/** Slides out the panel with the switches of Storage. */
export const SWITCHES: Point = { x: 187, y: 451 + TITLE_BAR };
/** Whether a click on a stack asks how many to take; on that panel. */
export const SPLIT_SWITCH: Point = { x: 80, y: 257 + TITLE_BAR };

/** The game's own fields; null for one that is not there. */
export type RawBags = {
  menuType: number | null;
  menuType2: number | null;
  isLocked: number | null;
  bagPage: number | null;
  bagSize: number | null;
  items: unknown[] | null;
  counts: unknown[] | null;
  locks: unknown[] | null;
  storagePage: number | null;
  storageSize: number | null;
  storedItems: unknown[] | null;
  storedCounts: unknown[] | null;
  isSmall: number | null;
  takesOnTap: number | null;
  asksHowMany: number | null;
  hasSwitches: number | null;
  /** The amount in the box, what the box is for, and the slot on the page. */
  box: (number | null)[];
};

export const READ_BAGS = `function () {
  const all = this.engine.gameAttributes.h;
  const ask = (read) => {
    try {
      const value = read();
      return value === undefined ? null : value;
    } catch (error) {
      return null;
    }
  };
  const number = (read) => {
    const value = ask(() => Number(read()));
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const list = (read) => {
    const value = ask(read);
    return Array.isArray(value) ? value.slice() : null;
  };
  const script = ask(() => all.PixelHelperActor[1].behaviors.cache.h.ActorEvents_116.script);
  return {
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    isLocked: number(() => all.OptionsListAccount[34]),
    bagPage: number(() => all.InventorySelected),
    bagSize: number(() => all.InventorySlotsOwned),
    items: list(() => all.InventoryOrder),
    counts: list(() => all.ItemQuantity),
    locks: list(() => all.LockedSlots),
    storagePage: number(() => all.OptionsList[3]),
    storageSize: number(() => all.ChestSlotsOwned),
    storedItems: list(() => all.ChestOrder),
    storedCounts: list(() => all.ChestQuantity),
    isSmall: number(() => all.OptionsListAccount[343]),
    takesOnTap: number(() => all.OptionsListAccount[1]),
    asksHowMany: number(() => all.OptionsListAccount[18]),
    hasSwitches: number(() => all.OptionsListAccount[2]),
    box: [23, 28, 76].map((i) => number(() => script._GeneralINFO[i])),
  };
}`;

const slotsOf = (
  items: unknown[],
  counts: unknown[],
  locks: unknown[] = []
): ItemSlot[] =>
  items.map((item, i) => ({
    item: String(item),
    count: item === "Blank" ? 0 : Number(counts[i]) || 0,
    isLocked: item === "LockedInvSpace" || Number(locks[i]) === 1,
  }));

/** What the fields say; null when one that is needed is not there. */
export const bagsOf = (raw: RawBags): LiveBags | null => {
  const { menuType, menuType2, bagPage, bagSize, items, counts } = raw;
  const { storagePage, storageSize, storedItems, storedCounts } = raw;
  if (
    menuType === null ||
    menuType2 === null ||
    raw.isLocked === null ||
    bagPage === null ||
    bagSize === null ||
    items === null ||
    counts === null ||
    raw.locks === null ||
    storagePage === null ||
    storageSize === null ||
    storedItems === null ||
    storedCounts === null
  ) {
    return null;
  }
  const isStorageOpen = menuType === BAG && menuType2 === STORAGE;
  const [amount, boxFor, boxSlot] = raw.box;
  return {
    isBagOpen: menuType === BAG && menuType2 === 0,
    isStorageOpen,
    isLocked: raw.isLocked !== 0,
    bag: {
      page: bagPage,
      pages: Math.ceil(bagSize / BAG_PAGE),
      slots: slotsOf(items, counts, raw.locks),
    },
    storage: {
      page: storagePage,
      pages: Math.ceil(storageSize / STORAGE_PAGE),
      isSmall: raw.isSmall === 1,
      asksHowMany: raw.takesOnTap === 1 && raw.asksHowMany === 1,
      hasSwitches: raw.hasSwitches === 1,
      slots: slotsOf(storedItems, storedCounts),
    },
    split:
      isStorageOpen && boxFor === SPLITS && amount != null && boxSlot != null
        ? { slot: boxSlot + STORAGE_PAGE * storagePage, amount }
        : null,
  };
};

const slotAt = (
  onPage: number,
  { left, top, size, columns }: typeof BAG_SLOTS
): Point => ({
  x: Math.floor(left + ((onPage % columns) + 0.5) * size),
  y: Math.floor(top + (Math.floor(onPage / columns) + 0.5) * size) + TITLE_BAR,
});

/** The middle of a slot of the bag, on its own page. */
export const bagSlotAt = (index: number): Point =>
  slotAt(index % BAG_PAGE, BAG_SLOTS);

/** The middle of a slot of Storage, on its own page. Small slots are half the
 *  size, so four pages are in view, the page in front first. */
export const storageSlotAt = (index: number, isSmall: boolean): Point =>
  slotAt(
    index % STORAGE_PAGE,
    isSmall
      ? {
          ...STORAGE_SLOTS,
          size: STORAGE_SLOTS.size / 2,
          columns: STORAGE_SLOTS.columns * 2,
        }
      : STORAGE_SLOTS
  );

/** The tab of a page of the bag; they get narrower with more pages. */
export const bagTabAt = (page: number, pages: number): Point => {
  const width = pages <= 5 ? 63 : pages <= 6 ? 52 : 45;
  return { x: Math.floor(632 + (page + 0.5) * width), y: 99 + TITLE_BAR };
};

/** The tab of a page of Storage: seven, seven above, and small ones on top. */
export const storageTabAt = (page: number): Point =>
  page < 14
    ? {
        x: Math.floor(148 + ((page % 7) + 0.5) * 65),
        y: (page < 7 ? 100 : 58) + TITLE_BAR,
      }
    : { x: Math.floor(148 + (page - 14 + 0.5) * 35), y: 25 + TITLE_BAR };
