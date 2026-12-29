// The Crop Transfer Tickets in the bag and in Storage, by the game's own state.

import type { ItemSlot, LiveBags } from "../../../game/game";

/** The game's own name for the ticket: docs/game-data/bags.md. */
const TICKET = "Quest80";
export const TICKET_IMAGE = { image: "game-items/crop_transfer_ticket" };
/** Half a slot: the ticket's image is on its slot when seen this near. */
export const SLOT_REACH = 37;

const isTicket = ({ item, count }: ItemSlot): boolean =>
  item === TICKET && count > 0;

export const ticketsIn = (slots: ItemSlot[]): number =>
  slots.reduce((sum, slot) => sum + (isTicket(slot) ? slot.count : 0), 0);

/** The first slot of the bag that holds one ticket and no more, null without.
 *  Of a pile the game drops all, and one trade would leave the rest there. */
export const singleTicket = ({ slots }: LiveBags["bag"]): number | null => {
  const index = slots.findIndex(
    (slot) => isTicket(slot) && slot.count === 1 && !slot.isLocked
  );
  return index < 0 ? null : index;
};

export const singleTickets = ({ slots }: LiveBags["bag"]): number =>
  slots.filter((slot) => isTicket(slot) && slot.count === 1 && !slot.isLocked)
    .length;

export const storedTicket = ({ slots }: LiveBags["storage"]): number | null => {
  const index = slots.findIndex(isTicket);
  return index < 0 ? null : index;
};

export const emptySlot = ({ slots }: LiveBags["bag"]): number | null => {
  const index = slots.findIndex(
    ({ item, isLocked }) => item === "Blank" && !isLocked
  );
  return index < 0 ? null : index;
};
