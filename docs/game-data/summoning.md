# Summoning

Summoning's matches by the game's own state (ADR 0123), read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/summoning.ts`; used by `match-by-data.ts` in `src/bun/scripts/world6/summoning`. The table that opens it is in [whereabouts.md](whereabouts.md).

## Sources

- **N.js**: the installed game's code, read 2026-12-29.
- **Live**: read on 2026-12-29 from the World 6 town with Farming open. One Endless match was played by it that day, from 101 wins: won 17 s after it began, with 276 clicks for units. The chest took clicks 5.1 s later, 7 of them, and was open 3.2 s after the last. Wins went to 102. Then two in a row were played, to 104: won 11 s and 95 s after they began, the second against 611 health on 4 rows of the board.

## Fields

`_GenINFO` and `_UIinventory14On` are of the script `ActorEvents_623` of `PixelHelperActor[24]`.

| Key                                             | Type / unit    | Meaning                                                                                                                                                                                                                                                                                                                                                            | How we know               | Confidence | Checked    |
| ----------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- | ---------- | ---------- |
| `Summon[0][u]`                                  | list of int    | Levels of the upgrades. 70 unlocks Endless                                                                                                                                                                                                                                                                                                                         | N.js; 70 at 1 live        | game code  | 2026-12-29 |
| `Summon[1]`                                     | list of string | Opponents that were beaten, by the game's names                                                                                                                                                                                                                                                                                                                    | N.js, live                | game code  | 2026-12-29 |
| `Summon[2]`                                     | list of number | Essence by colour                                                                                                                                                                                                                                                                                                                                                  | N.js, live                | game code  | 2026-12-29 |
| `Summon[3][0]`                                  | int            | Matches that can be begun. A match takes one, a win gives at least one back; more than 3 are cut to 3 when a board opens. The win's code runs again for each unit that gets across once the opponent's health is 0, and each run gives one, while the Endless wins go up by one only. Live, three wins gave 2, 6 and 3; that so many units got across is a `guess` | N.js; 3 live              | game code  | 2026-12-29 |
| `Summon[3][1]`                                  | s              | Time gathered for the familiars' EXP                                                                                                                                                                                                                                                                                                                               | N.js                      | game code  | 2026-12-29 |
| `Summon[4]`                                     | list of int    | Familiars by kind                                                                                                                                                                                                                                                                                                                                                  | N.js, live                | game code  | 2026-12-29 |
| `OptionsListAccount[319]`                       | int            | Endless wins                                                                                                                                                                                                                                                                                                                                                       | N.js; 101 live            | game code  | 2026-12-29 |
| `OptionsListAccount[321]`                       | 0 or 1         | The switch under the board: 1 leaves movement and numbers out                                                                                                                                                                                                                                                                                                      | N.js; 1 live              | game code  | 2026-12-29 |
| `MenuType2` (not a save key)                    | int            | 61 the opponents, 59 the board, 60 the upgrades                                                                                                                                                                                                                                                                                                                    | N.js                      | game code  | 2026-12-29 |
| `_UIinventory14On[63]`, `[77]` (not a save key) | 0 or 1         | The board, the opponents are drawn                                                                                                                                                                                                                                                                                                                                 | N.js; 0 live while closed | game code  | 2026-12-29 |
| `_GenINFO[114]` (not a save key)                | number         | State of the match, see below                                                                                                                                                                                                                                                                                                                                      | N.js; -1 live             | game code  | 2026-12-29 |
| `_GenINFO[123]`, `[125]` (not a save key)       | int            | Health left, the player's and the opponent's; `[124]`, `[126]` at the start                                                                                                                                                                                                                                                                                        | N.js; 5 live              | game code  | 2026-12-29 |
| `_GenINFO[144]` (not a save key)                | 2 ints         | Rows of the board that are shut at the top and at the bottom                                                                                                                                                                                                                                                                                                       | N.js; 3, 4 live           | game code  | 2026-12-29 |
| `_GenINFO[146]` (not a save key)                | int            | The chosen opponent: -1 none, 0 to 8 by colour, 9 Endless, 10 the Gambit, 11 the stones                                                                                                                                                                                                                                                                            | N.js; -1 live             | game code  | 2026-12-29 |

## State of a match

| `_GenINFO[114]` | What it is                                                                               |
| --------------- | ---------------------------------------------------------------------------------------- |
| -1              | The match can be begun                                                                   |
| 0               | It is on                                                                                 |
| 1               | Lost. 3.5 s later -1 again                                                               |
| 2               | Won: the rewards are given already. The chest takes clicks about 5.1 s later             |
| 2.1 to 2.8      | Each click anywhere adds 0.1                                                             |
| 4, then 5 to 6  | The chest opens by itself, in about 3.4 s                                                |
| 6               | A click anywhere goes back to the opponents, which the town may close at once, see below |

## When the opponents close by themselves

From N.js: while the character is on the floor of the World 6 town at x below 540, the town gives it Summoning's EXP. Anywhere else the town takes that away, and closes the open menu with it unless that is the board or the upgrades. So after a match the opponents stay open only for a character left of the table. Live, with the character by the rope at x 609, they were closed at once.

## What a click does

All in the game's own 960x540, by N.js.

- **Opponents**: Endless takes a click in x 660 to 800, y 11 to 46. The first chooses it, the next one opens its board. A click outside x 222 to 821, y 0 to 291 closes the panel, so a second click on the town's table does.
- **Board**: Begin Match is x 365 to 489, y 16 to 48. **With no match left the same click opens the Gem Shop.** The board closes at x 880 to 950, y 0 to 25, but not between the win and the end of the chest.
- **Units** come from a click between y 20 + 29 per shut row at the top, and 344 - 29 per shut row at the bottom, when there is mana for a card. They start at the left. With the upgrade for it, the same click hurts each enemy within 100 px of the mouse, so the Scripts click at the right.

## Unknowns

- Whether the rewards need the chest: by the code they are given at the win, and leaving before the chest was not tried.
- How long other matches take: `unknown`. The three Endless ones took 11 to 95 s.
- Whether a loss goes as the code says: none was seen live.
