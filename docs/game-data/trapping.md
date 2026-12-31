# Trapping

The traps of every character, and the three panels they are placed, deleted and collected on, by the game's own state (ADR 0123). Read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/traps.ts`; used by `src/bun/scripts/world3/trapping`.

## Sources

- **N.js**: the installed game's code (`app.asar` of 2026-12-20), read 2026-12-28.
- **Live**: read on the running game, 2026-12-28.
- **Frames**: our images found on Frames recorded on 2026-12-28.

## Fields

| Key                                                    | Type / unit   | Meaning                                                                                                 | How we know                                                | Confidence | Checked    |
| ------------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------- | ---------- |
| `PlacedTraps`                                          | list of traps | The traps of the character in play                                                                      | N.js. 8 live                                               | game code  | 2026-12-28 |
| `PlayerDATABASE[name].PldTraps`                        | list of traps | Those of another character. That the cloud's `PldTraps_<char>` is the same list is a `guess`            | N.js. 1 to 8 live                                          | game code  | 2026-12-28 |
| a trap, `[0]`                                          | int           | Its map; -1: no trap there                                                                              | N.js, live                                                 | game code  | 2026-12-28 |
| a trap, `[2]` and `[6]`                                | s             | The time that has passed, and the time it takes. It can be collected once `[2]` >= `[6]` and `[6]` > 50 | N.js. 3600 live for "60 Min"                               | game code  | 2026-12-28 |
| a trap, `[3]`, `[4]`, `[5]`, `[7]`, `[8]`              | mixed         | The critter, as `Critter2`; quantity; kind of box; EXP; chance of a rare one                            | N.js: the list that a click pushes                         | game code  | 2026-12-28 |
| `OptionsListAccount[47]`                               | int           | How many critters can be chosen                                                                         | N.js. 11 live                                              | game code  | 2026-12-28 |
| `CustomLists.TrapBoxInfo` (not a save key)             | list          | For each kind of box its times, in s at `[0]`. Shown "7d" is 576000, "8d" 720000                        | N.js, live                                                 | game code  | 2026-12-28 |
| `CustomLists.TrappingInfo` (not a save key)            | list          | The critters, in the order of the drone's panel                                                         | N.js, live, Frames                                         | verified   | 2026-12-28 |
| `ActorEvents_340._GenINFO[78]` (not a save key)        | int           | The critter chosen on the drone's panel; -1: none. In the script of `PixelHelperActor[7]`               | N.js. Live: followed the clicks                            | verified   | 2026-12-28 |
| `ActorEvents_340._GenINFO[79]`, `[80]` (not save keys) | px            | Where the drone's panel is on the map                                                                   | N.js. Live: followed the clicks                            | verified   | 2026-12-28 |
| `ActorEvents_340._GenINFO[83]` (not a save key)        | int           | The character the panel is on, by `GetPlayersUsernames`                                                 | N.js. Live: followed the clicks                            | verified   | 2026-12-28 |
| `ActorEvents_340._GenINFO[33]`, `[25]` (not save keys) | int           | The kind of box shown, and the time chosen                                                              | N.js. `[33]` live: followed the clicks, `[25]` not checked | game code  | 2026-12-28 |
| `ActorEvents_481._GenINFO[52]` (not a save key)        | int           | 1: Eagle Eye deletes, 0: it collects. In the script of `PixelHelperActor[8]`                            | N.js. 0 and 1 live, beside the picture                     | verified   | 2026-12-28 |

## Buttons

As the game's code tests a click: left, right, top, bottom, in its own 960x540. A Frame has them 32 lower.

| Panel (`MenuType2`)                             | Button                                 | Where                                           |
| ----------------------------------------------- | -------------------------------------- | ----------------------------------------------- |
| Drone (41), from `[79]`, `[80]` less the camera | Previous, next character               | -8 to 34 and 164 to 211, -58 to -3              |
|                                                 | Place Trap; Collect Traps; Delete Trap | 29 to 159; 214 to 349; 366 to 499, all -5 to 40 |
|                                                 | Critters, 5 a row                      | from 2, 45, each 41x41                          |
| Boxes (25)                                      | Previous, next kind                    | 10 to 58 and 58 to 105, 42 to 92                |
|                                                 | Times, 3 a row                         | from 10, 107, each 130x53, 135 and 55 apart     |
| Eagle Eye (32)                                  | Collect All or Trash All               | 613 to 740, 61 to 101                           |
|                                                 | Collect or delete                      | 119 to 181, 389 to 463                          |

- **The drone** stands in the World 3 town (map 100), in the upper part of it (told by the player, 2027-01-01). Its exact place, and whether the character must climb to it, are `unknown`.
- On the recorded Frames each of our images lies on its button. Live the drone's panel was where these numbers and the camera put it: Delete Trap at 835, 151, its image at 837, 152.
- **Collect All and Trash All are one button.** Only `_GenINFO[52]` and the picture tell them apart. Trash All deletes every trap of every character.
- Our images of Collect All lit and not lit are both found when it is lit, so they do not say whether anything is full. The traps do.
- The first click on a time only chooses it. Each later one places a trap while there is room.
- A skill opens Eagle Eye over the attacks, so `MenuType` is 6 then (N.js); from the drone's panel it is 0 (live).
