# Weekly Battle

The Weekly Battle of World 2 by the game's own state (ADR 0080), read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/weekly-battle.ts`; used by `play-by-data.ts` in `src/bun/scripts/world2/weekly-battle`. The boss that opens it is in [whereabouts.md](whereabouts.md#the-weekly-boss).

## Sources

- **N.js**: the installed game's code, read 2026-12-29.
- **Live**: read on 2026-12-29 at its fourth of 11 characters, first closed and then open. Open, the three SELECT buttons were seen at just the points that the reader gives. No pick, skip or reset was made live by the data yet.
- **Sheet**: the steps come from a public sheet, see `weekly-battle-data.ts`. On 2026-12-29 it had none: its boss was `#N/A`, and the coming weeks say "No strat yet".

## Fields

`_GenINFO` and `_UIinventory14On` are of the script `ActorEvents_623` of `PixelHelperActor[24]`.

| Key                                            | Type / unit | Meaning                                                                                   | How we know                      | Confidence | Checked    |
| ---------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------- | -------------------------------- | ---------- | ---------- |
| `OptionsListAccount[185]`                      | int         | Whose turn it is, from 0 by `GetPlayersUsernames`; their number when the battle is over   | N.js; 3 live                     | game code  | 2026-12-29 |
| `OptionsListAccount[186]`                      | number      | Damage dealt on the difficulty that is on                                                 | N.js; 271 live                   | game code  | 2026-12-29 |
| `OptionsListAccount[187]`                      | int         | Difficulties beaten in this battle, 5 at most                                             | N.js; 2 live                     | game code  | 2026-12-29 |
| `OptionsListAccount[188]`                      | int         | Trophies                                                                                  | N.js; 53 live                    | game code  | 2026-12-29 |
| `OptionsListAccount[189]`                      | int         | Most difficulties beaten this week. Only more than that gives trophies                    | N.js; 2 live                     | game code  | 2026-12-29 |
| `OptionsListAccount[190]`                      | 0 or 1      | 1: the reset of the day is used                                                           | N.js; 0 live                     | game code  | 2026-12-29 |
| `WeeklyBoss`, one-letter fields                | number      | The counts of the battle, see below. A new week and a reset delete them                   | N.js, live                       | game code  | 2026-12-29 |
| `MenuType2` (not a save key)                   | int         | 52 while it is open                                                                       | [open-screen.md](open-screen.md) | verified   | 2026-12-28 |
| `_UIinventory14On[10]` (not a save key)        | 0 or 1      | The panel is drawn                                                                        | N.js; 0 live while closed        | game code  | 2026-12-29 |
| `_GenINFO[28]` (not a save key)                | int         | The turn as the panel shows it                                                            | N.js; 3 live                     | game code  | 2026-12-29 |
| `_GenINFO[29]` (not a save key)                | px          | The left edge of the panel: 275, and 412 with the trophy shop out. 0 before it was opened | N.js; 0 live while closed        | game code  | 2026-12-29 |
| `_GenINFO[33]`, `[40]` (not a save key)        | int         | Not 0 while the panel, or its shop, slides: no click counts then                          | N.js; 0 live                     | game code  | 2026-12-29 |
| `_GenINFO[37]` (not a save key)                | 0 to 1000   | The week's random number; the boss is `WeeklyBOSS[floor(it / 1000 * 9)]`                  | N.js; 17 live, the first boss    | game code  | 2026-12-29 |
| `_GenINFO[38][turn]` (not a save key)          | int         | What the character is judged by, as an index of `WeeklyTASK`                              | N.js, live                       | game code  | 2026-12-29 |
| `_GenINFO[46][turn]` (not a save key)          | 3 ints      | The three choices from the top, as indexes of `WeeklyACTION`                              | N.js, live                       | game code  | 2026-12-29 |
| `CustomLists.WeeklyACTION[i]` (not a save key) | strings     | Text, exponent, factor, the field it adds to, kind: 0 ATTACK, 1 BUFF, 2 MISC              | N.js                             | game code  | 2026-12-29 |

## The one-letter fields

Only the ones that say what can be picked, and who is next. The others hold damage and bonuses.

| Field         | Meaning                                                                               |
| ------------- | ------------------------------------------------------------------------------------- |
| `f`, `h`      | For how many more picks ATTACK, or BUFF, is blocked                                   |
| `l`, `m`, `n` | ATTACK, BUFF and MISC picks so far. `l` and `m` go back to 0 at a rewind, `n` to -100 |
| `p`, `q`      | ATTACK and BUFF picks so far for the rewinds of choice 20 and 21, then -100           |
| `o`           | Extra turns of the last character                                                     |

## Who is next

The next character, but by N.js:

- Choice 15 with `l` 3 or more, and 16 with `m` 3 or more: the one before.
- Choice 17 with `n` 2 or more, 20 with `p` 9 or more, 21 with `q` 9 or more: the first. Each works once, as the count is -100 then.
- The last character with `o` above 0: the same once more. Choice 18 adds one to `o`.

## What a click does

All in the game's own 960x540, by N.js. `left` is `_GenINFO[29]`.

- **SELECT**: x `left` + 310 to 366, y 279 to 328, and 61 more for each row. It counts at once and cannot be taken back. Nothing happens on a blocked choice.
- **Pass on**: x `left` + 336 to 389, y 78 to 124, only when all three are blocked. The counts of `f` and `h` stay as they are.
- **The reset**: the first SELECT button, when the battle is over. So a step too many resets the battle, once a day.
- **The shop** slides the panel by 137 px, and the SELECT buttons with it.
- Tasks 10 to 14, 16 and 22 need the character whose turn it is in play; else no SELECT counts. None of the nine bosses in the code has such a task.

## Unknowns

- Whether the image of a SELECT button is seen on a blocked choice: not tried.
- The remaining one-letter fields, as far as they were not needed: `a`, `b`, `c`, `d`, `e`, `g`, `i`, `j` and `k` are used in the code for damage and bonuses, and are not described here.
