# Live whereabouts

Where the character in play is, what a teleport would take, and where the Sushi Station's button, the farm, the Summoning table, the weekly boss and Legumulyte's ledge are, by the game's own state (ADR 0123). Read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/whereabouts.ts`; the ways it is used for: `to-sushi-station.ts`, `to-farming.ts`, `to-summoning.ts`, `to-weekly-battle.ts`, `to-trader.ts` and `to-construction.ts` in `src/bun/scripts/game-nav`.

## Sources

- **N.js**: the installed game's code (`app.asar` of 2026-12-20), read 2026-12-28.
- **Live**: read on the running game, 2026-12-28, in the World 7 town and on map 1.

## Fields

| Key                                                          | Type / unit | Meaning                                                                                                                         | How we know                                                             | Confidence | Checked    |
| ------------------------------------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------- | ---------- |
| `CurrentMap`                                                 | int         | The map, see [open-screen.md](open-screen.md#fields)                                                                            | Live                                                                    | verified   | 2026-12-28 |
| `GetPlayersUsernames`, `UserInfo[0]`                         | strings     | The place of the character in play in the list is its `<char>` index in the Save, see [research.md](research.md#characters)     | N.js. 0 live, and the Save of that game had 0 as the active one         | verified   | 2026-12-30 |
| `CurrenciesOwned.WorldTeleports` (cloud: `CYWorldTeleports`) | int         | Teleports left                                                                                                                  | N.js: one is taken by a teleport that is not free, and drawn on the map | game code  | 2026-12-28 |
| `OptionsListAccount[95]` (cloud: `OptLacc[95]`)              | int         | 1: a teleport from one town to another is free                                                                                  | N.js. 1 live                                                            | game code  | 2026-12-28 |
| `DNSM.CompanionBon["30"]` (not a save key)                   | number      | 1: every teleport is free. 1.5: one is needed but not taken                                                                     | N.js. 1 live                                                            | game code  | 2026-12-28 |
| `ActorEvents_201._GenINFO[59]` (not a save key)              | list of int | Maps that are free to teleport to. In the script of `PixelHelperActor[3]`                                                       | N.js. 27, 11 and 216 live                                               | game code  | 2026-12-28 |
| `InventoryOrder`                                             | strings     | `Quest105` in it: a teleport destroys that item and kills the character                                                         | N.js                                                                    | game code  | 2026-12-28 |
| `BlockMovement`                                              | number      | 0: the character may move. A teleport sets it to 1, a chest to 10000                                                            | N.js. 0 live                                                            | game code  | 2026-12-28 |
| `Engine.enter`, `.leave` (not save keys)                     | object      | The fade between two maps; its `active` is true while it runs                                                                   | N.js, `isTransitioning`. Both null live, with none running              | game code  | 2026-12-28 |
| `Engine.cameraX`, `.cameraY` (not save keys)                 | px          | The left and top edge of what is shown of the map                                                                               | Live: 768, 484                                                          | verified   | 2026-12-28 |
| `CustomLists.Research[38]` (not a save key)                  | "x,y"       | The place of each button of the World 7 town, from (1163, 492) of the town                                                      | N.js                                                                    | game code  | 2026-12-28 |
| `ActorEvents_741._UIinventory17[73]` (not a save key)        | pictures    | 0: the bubble over the paper stack. 1 to 4: the buttons. The second opens the Sushi Station                                     | N.js: it sets `MenuType2` to 102                                        | game code  | 2026-12-28 |
| `ActorEvents_312._GenINFO[54]` (not a save key)              | list        | For each button of the Codex' Quick Ref tab, 1 when it takes a click. In the script of `PixelHelperActor[6]`. 8 is Construction | N.js, `cardQuickRef`. All 14 were 1 live                                | game code  | 2026-12-28 |
| `ActorEvents_312._UIinventoryOn7[46]` (not a save key)       | int         | 1 while the Quick Ref tab is drawn                                                                                              | N.js                                                                    | game code  | 2026-12-28 |
| `document.hasFocus()` (not a save key)                       | boolean     | False: the game drops every key, see [game-input.md](../game-input.md)                                                          | Live: Escape did nothing, and worked after a click                      | verified   | 2026-12-28 |

| `Engine.regions`, ID 11, on map 250 (not a save key) | box | What takes the click for Farming in the World 6 town: `realX`, `realY`, `regionWidth`, `regionHeight` | N.js. 485, 527, 104x76 live | game code | 2026-12-29 |
| `Engine.regions`, ID 23, on map 250 (not a save key) | box | What takes the click for Summoning in the World 6 town, as above | N.js. 475, 734, 88x100 live | game code | 2026-12-29 |
| `Engine.regions`, ID 16, on map 50 (not a save key) | box | What takes the click for the Weekly Battle in the World 2 town, as above | N.js. 1089, 104, 118x126 live | game code | 2026-12-29 |
| `Engine.regions`, ID 19, on map 100 (not a save key) | box | What takes the click for the trap drone in the World 3 town, as above | N.js. 998, 131, 108x172 live | verified | 2027-01-01 |
| `Engine.regions`, ID 8, on map 264 (not a save key) | box | What takes the click for the Emperor's banner, as above | N.js. 563, 314, 164x144 live | verified | 2027-01-01 |
| `Engine.regions`, ID 18, on map 300 (not a save key) | box | What takes the click for Research, see [research.md](research.md) | N.js. 940, 509, 124x148 live | verified | 2027-01-01 |
| `TowerInfo[6]` | int | The level of the Trapper Drone; below 1 the drone takes no click | N.js. 41 live | game code | 2027-01-01 |
| `PlayerMoveMaps[0]`, `[2]` (not a save key) | int, per character name | What the character does and the place it was last sent to. 5 and 15: it walks to the farm | N.js. 1 and 15 live, standing there with Farming open | game code | 2026-12-29 |
| `OtherPlayers[name].realX` (not a save key) | px | The middle of the character on the map | N.js | game code | 2026-12-29 |
| `ActorEvents_20._PlayerNode` (not a save key) | int | The place of the map it stands on. In the script of `OtherPlayers[name]` | N.js. 2 live on map 256 | game code | 2026-12-29 |

## Between two maps

From N.js, 2026-12-31 (`switchScene`, `enterScene`):

- `Engine.leave` is set when a change begins and is null again once the next map is entered. Its `active` is false a moment earlier, when the fade out is over, so the reader goes by whether `leave` is there.
- `Engine.sceneInitialized` is false while the next map loads. `Engine.enter` is active while it fades in.
- `CurrentMap` is set by the next map itself, once it is entered. Until then it is the map before.
- The map and the **Open screen** are read in one call, so that no change lies between them.
- `createTravel` waits for a change to end, up to 15 s. After a TELEPORT it gives the game 5 s more to show the new map; that number is a guess.

**A new map closes what was open** (N.js, 2027-01-01; told by the player too): the `init` of 162 of the 169 `SceneEvents_*` scripts sets `MenuType2` to 0. The other seven (10, 19, 23, 78, 95, 113, 115) do not in the part that was read; which maps they are is `unknown`. The script of every map also closes Alchemy and others that were opened by Quick Ref (`OptionsListAccount[34]` is 1 then).

Live on 2026-12-31, standing in the World 2 town: `leave` and `enter` null, `sceneInitialized` true. A change was not watched live.

## What a teleport takes

From N.js. Nothing when companion 30 is 1, when the map is in the free list, or from town to town with `OptionsListAccount[95]`. Else one, which must be left; with companion 30 at 1.5 it is not taken.

Two quests bar maps too: over 150 needs `Gobo5`, over 250 `Lafu_Shi6`. The reader does not read them: such a teleport changes nothing, and the way gives up after three tries.

## The town's buttons

From N.js, looked at every 30 ms on map 300:

- They grow for 0.3 s while the **mouse** is over x 1083 to 1413, y 484 to 634 of the town, and the character may move. Away from there they shrink again and the bubble is back. Where the character stands does not matter by this code.
- A button the account has not unlocked gets opacity 0 as they grow. Before that its opacity says nothing.
- A click counts in a box of 100x60 at the button's place, with no screen of a feature open.
- The first button is Mr. Minehead's, the second the Sushi Station's. His middle is (1213, 522) of the town; clicked there live on 2027-01-01, Minehead opened.
- The Sushi Station's middle is so (1295, 545) of the town. With the camera at 768, 484 that is (527, 93) on a **Frame**. Clicked there live: it opened the station.

## The farm

From N.js, on map 250. A click in the farm's box counts while no screen is open, the character may move, and the mouse is above y 474 of the game. With the character at place 15 it opens Farming at once. Else the character is sent there, and Farming opens when it arrives. How long the longest walk takes is `unknown`; whether AUTO disturbs the walk is `unknown` too. Live on 2026-12-29 with AUTO off, Farming opened 1.3 s after the click, from a short way off.

## The Summoning table

From N.js, on map 250. A press in the table's box opens Summoning at once, wherever the character is, while the character may move and the mouse is above y 474 of the game. The table is on the floor of the town, so it is below the window while the character is on the farm's platform.

The rope down is at x 609 between the platform at y 620 and the floor at y 862 (`NodeNeighborConnectorX`, `NodeY`, read live). A click within 25 px of it, from 32 under the platform to 42 over the floor and above y 470 of the window, sends the character to the other end. With the character at the farm the camera was at y 189, so only about 6 px of the rope took a click. Live on 2026-12-29 one click on the rope brought the character down in about 1 s, and one on the table opened Summoning 0.3 s later.

The image `summoning.png` is of a small figure that hops at the left of the table, seen 57 px left of the middle of the box and 24 to 29 above it. That is outside the box, so by the code a click on the figure does not open Summoning. On 2027-01-01 two of them were seen right over the table, 6 px left and 9 px right of its middle and 21 to 30 above it. What moves them is `unknown`, so the image only says that the table is near.

## The weekly boss

From N.js, on map 50. A press in the box opens the Weekly Battle at once, wherever the character is, while the character may move, the mouse is above y 474 of the game, and the account's highest class level is 60 or more. The boss drawn there is another one each week. Live on 2026-12-29: after a teleport the camera was at 164, 0, so the middle of the box was at x 984, right of the window. A walk of 1.4 s brought it in, and one click opened the Weekly Battle within 0.2 s.

From the lowest floor of the town, at y 422 by N.js, the boss is in the window as well: live on 2027-01-01 the camera stayed at the top of the map there, and one click opened the Weekly Battle.

## The trap drone

From N.js, on map 100. A click in its box counts while no screen is open, the character may move and the Trapper Drone is built. At place 22 the panel opens at once. Else the character walks there, from any floor, and it opens when it arrives. Live on 2027-01-01:

- **Where it is**: on the highest of the three floors (y 260, 510 and about 700 to 740). After a teleport the character is on the middle one with the camera at 352, 201, so only the lower end of the box is in the window. A click there, at (700, 83) on a **Frame**, opened the panel in 0.9 s.
- **From the lowest floor** the box is above the window. The rope at x 1113, from y 260 to 510, is not: one click on it brought the character all the way up, over both ropes, in under 2 s.
- **Once, of five tries,** the character arrived and the panel did not open. The next click opened it. Why is `unknown`.
- Our image `trapping_drone` was not found in the window where the character comes in (0.53), nor with the panel open.

## The Emperor's banner

From N.js, on map 264: as the drone, with place 9, and it opens 50 ms after the character is there. Live on 2027-01-01: in the window after a teleport, and open 1 s after one click. There are monsters on the map, so our way turns AUTO off first; whether AUTO disturbs the walk is `unknown`.

## Legumulyte's ledge

From N.js, on map 258: place 10, from x 58 to 260 at y 727. The character walks there by a click from 40 above to 30 below that line, above y 470 of the window, with no panel open and **AUTO off**. A ticket falls 23 px left of the character, and is his left of x 254. Live on 2026-12-29: after a teleport the character was 188 px from the middle of the ledge and the camera at 0, 292, so the ledge was in the window. One click at (150, 745) of the map brought it there in 2 s, by a way round, and opened no talk.

From the right of the map the ledge is out of the window. The reader then gives the nearest of the map's 11 places that takes a click (`BROODNEST_PLACES`, from N.js), and the character goes from one to the next. By the numbers at most five such walks lead to the ledge from each place. Live on 2027-01-01: from the right, 786 px away, three clicks and 8.6 s. A click on the very end of a place (x 270 of the one from 270) did nothing three times, and one at x 285 worked, so the points are 15 px inside.

## Quick Ref

From N.js: with the Codex open on tab 2 and drawn, a click in x 399 to 940, y 125 to 417 of the game counts for button `floor((x - 399) / 108) + 5 * floor((y - 122) / 108)`, when that button's flag is 1. Construction's middle is so (777, 316) on a **Frame**, the point our Scripts clicked before. The flags are set in the `init` of the script (N.js), by what is unlocked then: see the table. How often that runs is `unknown`, so a 0 is not taken for "locked", only for "no click now".

- **AUTO and the bottom bar** are read along: `PlayerAutoMoveTOGGLE`, and the middle of ATTACKS, AUTO, ITEMS, CODEX, MAP and PLAYERS as drawn (names in `open-screen.md`). Live on 2026-12-28 the six places matched the recorded boxes.
- **Quick Ref buttons** by number are in the table below.

What each button sets, `MenuType` and `MenuType2`, and what sets its flag: `game code`, from `_event_cardQuickRef` and `init` of `ActorEvents_312`, read 2027-01-01. The same day all 14 flags were 1 live. The names of 1, 5 and 8 are `verified`; the others are `inferred` from the code that handles their screen, and none of those was opened live.

| Button | Opens                                                                       | Sets            | Its flag is 1                                          |
| ------ | --------------------------------------------------------------------------- | --------------- | ------------------------------------------------------ |
| 0      | Anvil                                                                       | 0.1, 2          | always                                                 |
| 1      | Storage; not in a dungeon                                                   | 1, 6            | always                                                 |
| 2      | Stamps                                                                      | 1, 14           | `NPCdialogue.Mr_Pigibank` >= 9999                      |
| 3      | Tasks                                                                       | 0, 23           | `NPCdialogue.Grasslands_Gary` >= 9999                  |
| 4      | Obols                                                                       | 0.2, 5          | `NPCdialogue.Obol_Altar` >= 2                          |
| 5      | Alchemy                                                                     | 0.78, 21        | `NPCdialogue.Builder_Bird` >= 2                        |
| 6      | By `OptionsListAccount[489]`: 2 Bubba, 1 the kangaroo (`Roo`), else the owl | 0, 94, 65 or 64 | always                                                 |
| 7      | Arcade; not in a dungeon                                                    | 0, 35           | `NPCdialogue.Builder_Bird` >= 2                        |
| 8      | Construction                                                                | 0, 28           | `KillsLeft2Advance[50][0]` < 1                         |
| 9      | Gaming; not in a dungeon                                                    | 0, 45           | `KillsLeft2Advance[150][0]` < 1                        |
| 10     | 3D Printer                                                                  | 0, 30           | `KillsLeft2Advance[50][0]` < 1 and `TowerInfo[0]` >= 1 |
| 11     | Sneaking (`Ninja`)                                                          | 0, 56           | `Ninja("EmporiumBonus", 0)` is 1                       |
| 12     | Spelunking                                                                  | 0, 82           | `Spelunk("QuickRefUnlocked")` is 1                     |
| 13     | The tournament                                                              | 0, 98           | always                                                 |

Farming, Summoning, the Weekly Battle, the Sushi Station, Research and Minehead have no button. In N.js things on a map open them. Two open from more than the World 7 town: the Sushi Station also at place 0 of map 318, Sushi Perimeter, and Minehead also from a scene of its own (`SceneEvents_151`), with `Grid_Bonus` 129; which map that is, is `unknown`. Neither was tried live.
