# Farming

The Farming plots by the game's own state (ADR 0080), read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/farming.ts`; used by `src/bun/scripts/world6/farming/collect-by-data.ts`.

## Sources

- **N.js**: the installed game's code, read 2026-12-29.
- **Live**: 34 plots read on 2026-12-29 from the World 6 town with Farming closed: 30 grown at overgrowth 7 to 11, 4 of Medal growing. Read again later that day with Farming open, the 30 were at overgrowth 13 to 18. Plot 4 was harvested at 18 with one click: 131 ms later it read as not grown with overgrowth 0, and about 6 s after that as grown again at overgrowth 8.

## Fields

| Key                                         | Type / unit | Meaning                                                                                                                                                                                | How we know | Confidence | Checked    |
| ------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------- | ---------- |
| `FarmPlot[p]`                               | list        | One plot. 0 is at the bottom left, nine to a row, the rows go up                                                                                                                       | N.js, live  | game code  | 2026-12-29 |
| `FarmPlot[p][0]`                            | int         | Its seed, -1 for none: 0 Basic, 1 Earthy, 2 Bulbo, 3 Sushi, 4 Mushie, 5 Glassy, 6 Medal                                                                                                | N.js, live  | game code  | 2026-12-29 |
| `FarmPlot[p][1]`                            | number      | Growth. Grown at `14400 * 1.5^seed`; Medal at 25200 times the growth rate of plot 0                                                                                                    | N.js, live  | game code  | 2026-12-29 |
| `FarmPlot[p][2]`                            | int         | How far the crop has evolved within its seed. Stays at a harvest                                                                                                                       | N.js        | game code  | 2026-12-29 |
| `FarmPlot[p][3]`                            | 0 or 1      | 1 when it is locked and does not evolve                                                                                                                                                | N.js        | game code  | 2026-12-29 |
| `FarmPlot[p][4]`                            | int         | Crops on it. 0 until it is grown, and after a harvest                                                                                                                                  | N.js, live  | game code  | 2026-12-29 |
| `FarmPlot[p][5]`                            | int         | Overgrowth: a harvest gives `2^n` times the crops, at most 1e9                                                                                                                         | N.js, live  | game code  | 2026-12-29 |
| `FarmPlot[p][6]`                            | number      | Growth since it was grown. Each time it is full, it is taken off again and may add one overgrowth                                                                                      | N.js        | game code  | 2026-12-29 |
| `FarmCrop[c]`                               | number      | Crops of kind c in stock                                                                                                                                                               | N.js        | game code  | 2026-12-29 |
| `FarmUpg[0]`                                | int         | The seed a click on an empty plot plants                                                                                                                                               | N.js        | game code  | 2026-12-29 |
| `ActorEvents_623._GenINFO` (not a save key) | list        | `[54]` the page of the compost bag: 0 the bag, 1 seeds, 2 tools, 3 crop info. `[55]` the tool: 0 none, 1 dig up, 4 lock, 5 grow, 6 plot ranks. In the script of `PixelHelperActor[24]` | N.js, live  | game code  | 2026-12-29 |

## How it opens

By a click on the farm in the World 6 town, see [whereabouts.md](whereabouts.md#the-farm). `src/bun/scripts/game-nav/to-farming.ts` goes there from any map.

## What a click on a plot does

The game counts a click for plot `floor((x - 165) / 85) - 9 * floor((y - 336) / 111)`, from x 171 to 930 and y 0 to 432 of its own 960x540, while `MenuType2` is 54 and the view has moved past x 465. A Frame has it 32 lower.

- Empty plot, no tool: plants the seed of `FarmUpg[0]`.
- Grown plot, no tool: harvests it. A growing one: nothing.
- Dig up: takes the crop away, **grown or not, without giving it**. Grow: spends one from `FarmUpg[19]`.
- Lock, or the crop info open: a click on a growing plot switches its lock, so a second click right after a harvest does too.

"Collect all" in the bag (x 15 to 136, y 102 to 148, page 0) harvests every grown plot, whatever its overgrowth.
