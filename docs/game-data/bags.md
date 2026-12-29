# The bag and Storage

The bag of the character in play and the Storage chest, by the game's own state (ADR 0080). Read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/bags.ts`; used by `get-by-data.ts` and `trade-by-data.ts` in `src/bun/scripts/world6/farming`.

## Sources

- **N.js**: the installed game's code, read 2026-12-29.
- **Live**: read on 2026-12-29 with the bag and Storage closed. No item was moved.

## Fields

| Key                                             | Type / unit    | Meaning                                                                                                                                                                                  | How we know                                   | Confidence | Checked    |
| ----------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------- | ---------- |
| `InventoryOrder[i]`                             | string         | The item in slot i of the bag, 16 to a page. `Blank` is empty, `LockedInvSpace` not owned. `Quest80` is the Crop Transfer Ticket                                                         | N.js; the ticket's name live in the item list | game code  | 2026-12-29 |
| `ItemQuantity[i]`                               | number         | How many are in it                                                                                                                                                                       | N.js                                          | game code  | 2026-12-29 |
| `LockedSlots[i]`                                | 0 or 1         | 1: the player locked the slot                                                                                                                                                            | N.js. Live 112 long, 6 of them 1              | game code  | 2026-12-29 |
| `InventorySlotsOwned`                           | int            | Slots of the bag. `ceil(n / 16)` pages                                                                                                                                                   | N.js. 87 live                                 | game code  | 2026-12-29 |
| `InventorySelected`                             | int            | The page of the bag in front                                                                                                                                                             | N.js. 5 live                                  | game code  | 2026-12-29 |
| `ChestOrder[i]`, `ChestQuantity[i]`             | string, number | As the first two, for Storage, 24 to a page                                                                                                                                              | N.js                                          | game code  | 2026-12-29 |
| `ChestSlotsOwned`                               | int            | Slots of Storage                                                                                                                                                                         | N.js. 547 live                                | game code  | 2026-12-29 |
| `OptionsList[3]`                                | int            | The page of Storage in front                                                                                                                                                             | N.js. 20 live                                 | game code  | 2026-12-29 |
| `OptionsListAccount[1]`                         | 0 or 1         | 1: a click on a stack of Storage takes it, instead of showing what it is                                                                                                                 | N.js. 1 live                                  | game code  | 2026-12-29 |
| `OptionsListAccount[18]`                        | 0 or 1         | 1: that click asks how many to take. Only with the one before                                                                                                                            | N.js. 0 live                                  | game code  | 2026-12-29 |
| `OptionsListAccount[2]`                         | 0 or 1         | 1: the panel with the switches of Storage is out                                                                                                                                         | N.js. 1 live                                  | game code  | 2026-12-29 |
| `OptionsListAccount[34]`                        | int            | Not 0: the game moves no items                                                                                                                                                           | N.js. 0 live                                  | game code  | 2026-12-29 |
| `OptionsListAccount[343]`                       | 0 or 1         | 1: small slots, four pages in view                                                                                                                                                       | N.js. 1 live                                  | game code  | 2026-12-29 |
| `ActorEvents_116._GeneralINFO` (not a save key) | list           | `[28]` what the box asks an amount for: 0 none, 1 and 2 coins, 3 a stack. `[23]` the amount, 1 at first for a stack. `[76]` the slot on its page. In the script of `PixelHelperActor[1]` | N.js. 0, 0 and -1 live with no box            | game code  | 2026-12-29 |

## Where a click counts

From N.js, in the game's own 960x540; a Frame has it 32 lower.

- **Bag**, with `MenuType` 1: slot `floor((x - 640) / 74) + 4 * floor((y - 135) / 74)` of the page. Tabs at y 70 to 128: `floor((x - 632) / w)`, with w 63 up to 80 slots, 52 up to 96, else 45.
- **Storage**, with `MenuType2` 6 as well: slot `floor((x - 154) / 74) + 6 * floor((y - 135) / 74)`; small ones by 37 and 12. Tabs at y 77 to 124 for the pages 0 to 6 and at y 38 to 78 for 7 to 13, by `floor((x - 148) / 65)`; at y 0 to 39 from page 14 on, by 35.
- **Switches**: a click in x 144 to 230, y 432 to 470 slides the panel out or in. On it, x 30 to 130: small slots y 21 to 84, taking by click y 90 to 152, **asking how many y 226 to 288**. Beside them are switches that must not be hit: y 158 to 220 puts the whole bag into Storage, y 294 to 356 sorts Storage.
- **OK of the box**: x 508 to 590, y 193 to 239. A press there picks up the amount, and letting go over a slot of the bag puts it there; the box stays for the next.

## Dropping an item

From N.js: an item of the bag let go at x below 407 or y below 72, with no Storage open, falls on the map, **the whole pile of it**. It lands 23 px left of the middle of the character, 36 px above the floor it stands on.
