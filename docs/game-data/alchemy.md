# Alchemy

The Brewing tab of World 2 Alchemy by the game's own state (ADR 0080), read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/alchemy.ts`; used by `src/bun/scripts/world2/alchemy-upgrade/upgrade-by-data.ts`. The Prismatic page reads the levels from a Save (`src/parsers/alchemy.ts`).

## Sources

- **N.js**: the installed game's code, read 2026-12-29.
- **Live**: read on 2026-12-29 with Alchemy closed: levels, names, pages and places. Then with it open: all 11 bubbles of the page were opened by the data, each cauldron turned to its page. Every bubble was seen within 6 px of its place, and UPGRADE within 4 px. Then three clicks on UPGRADE, 10 ms apart, took Grind Time from 30,075 to 30,079. Liquid 1 fell by 3106 and liquid 2 by 3056, two times the cost of a level by the formula below, so one click was lost.
- **Art**: the game's own pictures of all 140 bubbles, compared with the app's 11 images on 2026-12-29. Each image fits one picture of its cauldron far better than any other, by 0.82 to 1.00 against 0.68 at most. The 0.82 was Warriors Rule: its image held parts of the wall behind the bubble and was not found live. It was cut anew from inside the bubble, and is now seen at 1.00.

## Fields

`_GenINFO` and `_UIinventoryOn6` are of the script `ActorEvents_232` of `PixelHelperActor[5]`.

| Key                                                     | Type / unit | Meaning                                                                                                    | How we know               | Confidence | Checked    |
| ------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------- | ------------------------- | ---------- | ---------- |
| `CauldronInfo[0..3][i]`                                 | int         | Level of bubble i of Power, Quicc, High-IQ and Kazam; 0 is locked                                          | N.js, live                | game code  | 2026-12-29 |
| `CauldronInfo[7][0..3]`                                 | int         | The page each cauldron shows, 0 to 6, five bubbles each                                                    | N.js; all 6 live          | game code  | 2026-12-29 |
| `CustomLists.AlchemyDescription[c][i]` (not a save key) | strings     | `[0]` name, `[5..8]` what a level costs, or `Blank`                                                        | N.js, live                | game code  | 2026-12-29 |
| `CustomLists.AlchemyCoords[c][i]` (not a save key)      | px          | Place of the bubble                                                                                        | N.js, live                | game code  | 2026-12-29 |
| `_UIinventoryOn6[21]` (not a save key)                  | 0 or 1      | Alchemy is drawn; `MenuType2` is 21 then                                                                   | N.js; 0 live while closed | game code  | 2026-12-29 |
| `_UIinventoryOn6[34]` (not a save key)                  | 0 or 1      | A panel is drawn                                                                                           | N.js; 0 live while closed | game code  | 2026-12-29 |
| `_GenINFO[17]` (not a save key)                         | int         | The tab: 0 brewing, 1 liquid, 2 vials, 3 sigils                                                            | N.js                      | game code  | 2026-12-29 |
| `_GenINFO[20]` (not a save key)                         | int         | What is chosen: -1 nothing, 0 to 19 the bubbles in view, 20 to 23 the cauldrons, above that the other tabs | N.js; -1 live             | game code  | 2026-12-29 |
| `_GenINFO[21]` (not a save key)                         | int         | What the panel is drawn for. An upgrade sets it to -1, and the panel is drawn anew                         | N.js; -1 live             | game code  | 2026-12-29 |
| `_GenINFO[32]` (not a save key)                         | px          | The corner of the panel                                                                                    | N.js                      | game code  | 2026-12-29 |
| `_GenINFO[39]` (not a save key)                         | 2 ints      | Cauldron and bubble that UPGRADE is for                                                                    | N.js                      | game code  | 2026-12-29 |

The page's "EXP" is `GRIND_TIME`, bubble 8 of Kazam.

## Clicks

In the game's own 960x540; a Frame has them 32 lower. By N.js.

- A tab: x 2 to 329 and y 11 to 56, 83 wide each. It also closes any panel.
- The arrows of cauldron c: x 27 to 70, plus 184 c. y 70 to 108 is a page up, 108 to 146 a page down. Up works only when the first bubble of the next page is unlocked.
- A bubble: the nearest unlocked one within 50 of its place + 17, + 17. A second click on it closes its panel. A click on the panel itself chooses nothing.
- UPGRADE: x 254 to 334 and y 160 to 205 from the corner of the panel, when the mouse is let go. It takes a level when all costs are there, or more with the bonus for double levels. Held for 30 ticks, it goes on by itself.
- **x 600 to 686 and y 12 to 55, with a bubble's panel open, pays with atom particles.** The helper never clicks there.

The game keeps one mark for "the mouse was let go" and looks at it once a frame, so two clicks within a frame count as one. 48 of 48 clicks on an arrow landed at 10 ms each, so a frame is shorter than that as a rule. After an upgrade the game counts all items and draws the panel anew, which probably makes the frame longer (`guess`). The helper clicks UPGRADE once in 40 ms since then; how many of those land was not measured.

## What a level costs

By N.js. The liquids of Grind Time cost just that live; the other items were not checked.

- A liquid: `AlchemyDescription[c][i][11 + k]` + floor(level / 20).
- Any other item but `Bits`: a cost that grows with the level, cut by several bonuses, and never over 1,000,000,000.
- A click gives ceil(`DNSM.AlchBubbles.DoubleBubbleUpg` / 100) levels, 1 at least, and one more by the chance that is left over. Live the bonus was 118: 2 levels, and 3 at times.

## Unknowns

- What Escape does here: the way by the data does not use it.
- How UPGRADE looks when a level cannot be paid for.
- `CauldronBubbles`, `CauldronJobs0`, `CauldronJobs1`, `CauldronP2W` and the other lists of `CauldronInfo` are not mapped here.
