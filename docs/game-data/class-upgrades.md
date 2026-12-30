# Class upgrades

The upgrade lists of the Grimoire and the Tesseract, by the game's own state (ADR 0123). Read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/upgrades.ts`; used by `src/bun/scripts/_shared/upgrader/upgrade-by-data.ts`.

## Sources

- **N.js**: the installed game's code (`app.asar` of 2026-12-20), read 2026-12-28.
- **Live**: read on the running game, 2026-12-28: both panels open and scrolled.
- **Frame**: the Grimoire, recorded on 2026-12-28. The Tesseract, nine of the same day.

## Fields

| Key                                                                             | Type / unit | Meaning                                                                                                            | How we know                                           | Confidence | Checked    |
| ------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | ---------- | ---------- |
| `Grimoire`, `Arcane`                                                            | list of int | The level of each upgrade, of the Grimoire and the Tesseract. Longer than the list of upgrades                     | N.js. Live beside the Frames, for the levels in view  | verified   | 2026-12-28 |
| `CustomLists.GrimoireUpg`, `.ArcaneUpg` (not save keys)                         | list        | 55 and 63 upgrades: `[0]` name, `[3]` which resource, `[4]` highest level, `[6]` the sum of levels that unlocks it | N.js, live                                            | game code  | 2026-12-28 |
| `ActorEvents_670._GenINFO[150]`, `ActorEvents_713._GenINFO[28]` (not save keys) | int         | The upgrade in the first row. In the scripts of `PixelHelperActor[25]` and `[26]`                                  | N.js. Live: both followed each click on the scrollbar | verified   | 2026-12-28 |
| `ActorEvents_670._GenINFO[153]`, `ActorEvents_713._GenINFO[31]` (not save keys) | int         | The last that can be in the first row, set when the panel opens. Before that it was 3 live                         | N.js. Live: both followed each click on the scrollbar | verified   | 2026-12-28 |
| `OptionsListAccount[330 + n]`, `[388 + n]`                                      | number      | What is left of resource n, of the Grimoire and the Tesseract. Not read by the helper                              | N.js                                                  | game code  | 2026-12-28 |

## Buttons

In the game's own 960x540; a Frame has them 32 lower.

|                           | Grimoire                             | Tesseract                |
| ------------------------- | ------------------------------------ | ------------------------ |
| UPGRADE of row n (0 to 7) | x 696 to 780, y 56 + 51n to 93 + 51n | x 800 to 900, the same y |
| A press on the scrollbar  | x 780 to 840, y 48 to 440            | x 917 to 960, the same y |

- While the bar is pressed the ball is at `y - 57`, from 0 to 371, and the first row is `floor(ball / (371 / (1 + last)))`.
- A click buys one level when the upgrade is unlocked, below its highest level and paid for; else nothing happens.
- Our image of the UPGRADE button is found on all eight rows of the Frame, dimmed ones too, so it does not say whether one can be bought.
- Live, the Grimoire's list went to the wanted row at the first click for rows 0, 1, 7, 23, 24, 30, 40, 46 and 47, and our image was on the button of the wanted upgrade each time. The names and levels in two pictures were those the game gave.
- Live, two clicks on the UPGRADE button of upgrade 27 took it from 105 to 107 and took from resource 0 (`OptionsListAccount[330]`) only.
- The Tesseract has no UPGRADE button on an upgrade that is locked or at its highest level; the Grimoire shows it dimmed. Our image of the Tesseract's button was found on just the rows that have one, in all nine Frames.
- Live, the Tesseract's list went to the wanted row at the first click for rows 0, 1, 2, 23, 24, 40, 46, 47, 48 and 55.
