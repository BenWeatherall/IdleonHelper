# Compass

The Compass's map of upgrades, by the game's own state (ADR 0123). Read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/compass.ts`; used by `src/bun/scripts/class-specific/compass/buy-by-data.ts`.

## Sources

- **N.js**: the installed game's code (`app.asar` of 2026-12-20), read 2026-12-28.
- **Live**: read on the running game, 2026-12-28, with the Compass closed, then open.
- **Frame**: 15 panels, both sides of their upgrade, of the same day.

## Fields

| Key                                         | Type / unit    | Meaning                                                                                                                                                                                                                                                                                                     | How we know                  | Confidence | Checked    |
| ------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ---------- | ---------- |
| `Compass[0]`                                | list of int    | The level of each upgrade                                                                                                                                                                                                                                                                                   | N.js, live beside the Frames | verified   | 2026-12-28 |
| `Compass[1]`                                | list of 0 or 1 | 1 for each Titan (abomination) whose upgrade, 60 + n, is unlocked                                                                                                                                                                                                                                           | N.js                         | game code  | 2026-12-28 |
| `Compass[2]`                                | list of string | Portals opened, as `map_portal`                                                                                                                                                                                                                                                                             | N.js, live                   | game code  | 2026-12-28 |
| `CustomLists.CompassUpg` (not a save key)   | list           | 173 upgrades: `[0]` name, `[3]` which dust, `[4]` highest level, `[7]` and `[8]` its place on the map. The same order as `COMPASS_UPGRADE_DEFS`                                                                                                                                                             | N.js, live beside the Frames | verified   | 2026-12-28 |
| `OptionsListAccount[357 + n]`               | number         | What is left of dust n. Not read by the helper                                                                                                                                                                                                                                                              | N.js                         | game code  | 2026-12-28 |
| `ActorEvents_713._GenINFO` (not a save key) | list           | `[0]` the chosen upgrade or -1, `[1]` zoom from 0.4 to 1, `[3]` the mouse (0 up, 1 pressed, 2 dragging), `[4]` the place of the map, `[5]` how far the drag under way has moved it, `[14]` the unlocked upgrades. In the script of `PixelHelperActor[26]`. `[14]` is empty until the Compass is opened once | N.js, live beside the Frames | verified   | 2026-12-28 |

## Places

In the game's own 960x540; a Frame has them 32 lower.

- The corner of an upgrade's picture is `[4] + [5] + place * zoom`, its middle 28 further each way. It is held within x 185 to 835 and y 44 to 407 at zoom 1, and fades out over the 20 pixels beyond.
- A click takes the first unlocked upgrade within 33 pixels of it, each way. At zoom 1 no two lie that near to each other. A click on the chosen one closes its panel, and so does one on nothing.
- The panel is 319 by 164. It goes by the **middle** of the upgrade's picture (Frames; the code reads as if by the corner): its x is that + 36, or - 355 where + 36 would be over 573; its y is that - 82, held within 43 to 300.
- UPGRADE is at 200 to 312, 110 to 160 of the panel. **What counts is where the mouse is let go**, so a drag that ends there with the panel open can buy.
- A press left of 175 or right of 905 closes the Compass, and so does the X at 864 to 902, 0 to 32.
- The wheel zooms by 0.1 a step. A drag starts after 6 pixels and closes the panel.
- UPGRADE is a brighter button when it can be bought. At the highest level, or with too little dust, it is a darker one.
- Live, two clicks on UPGRADE took upgrade 147 from 20 to 22 and took from dust 3 (`OptionsListAccount[360]`) only.
