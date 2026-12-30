# The Emperor

The Emperor of World 6 by the game's own state (ADR 0123), read from the running game over its debug port. Reader: `src/bun/game/emperor.ts`; used by `src/bun/scripts/world6/boss/`. His HP, his tries as the Save has them and his loot: [cards.md](cards.md).

## Sources

- **N.js**: the installed game's code, read 2026-12-28.
- **Live**: `OptionsListAccount[369]` 85 and `[370]` -13 (14 tries), read 2026-12-28 on another map. Then through RESET, ENTER, a long fight, the kill and the way back: maps, banner, both counts, his health and the place of the character read as below. `BossHP` is below 0 at the kill, and the count of kills goes up with it.

## Fields

| Key                                       | Type / unit | Meaning                                                                                            | How we know | Confidence | Checked    |
| ----------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------- | ----------- | ---------- | ---------- |
| `OptionsListAccount[369]`, `OptLacc[369]` | int         | Kills; the Showdown is one more. Goes up by 1 when he dies, down by 1 at the second click on RESET | N.js, live  | game code  | 2026-12-28 |
| `OptionsListAccount[370]`, `OptLacc[370]` | int         | `1 - tries left`. ENTER adds 1, at the click                                                       | N.js, live  | game code  | 2026-12-28 |
| `CurrentMap` (running game)               | int         | 264 in front of the castle, 266 the fight                                                          | N.js        | game code  | 2026-12-28 |
| `MenuType2` (running game)                | int         | 78 while his banner is open, with `MenuType` 0. It opens once the character stands at it           | N.js        | game code  | 2026-12-28 |
| `BossHP` (running game)                   | number      | His health left, in the fight. Each of his hits on the character adds 2% of its most               | N.js, live  | game code  | 2026-12-28 |
| `Player[0].realX`, `realY` (running game) | px          | Where the character is on the map                                                                  | Live        | verified   | 2026-12-28 |

## Places

In the game's own 960x540; a Frame has them 32 lower.

- RESET: x 20 to 75, y 420 to 471, only above 0 kills. The first click asks, the second lowers; a click elsewhere takes the question back.
- ENTER: x 123 to 322, y 414 to 462, with tries left and not in Tempest Form.
- A click from x 440 on closes the banner.
