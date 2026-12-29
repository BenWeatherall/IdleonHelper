# Boss fights

The boss fights of worlds 1 to 5 (Amarok, Efaunt, Chizoar, Troll, Kattlekruk), by the game's own state (ADR 0080). Read from the running game over its debug port, not from a **Save**. Reader: `src/bun/game/boss.ts`; used by `src/bun/scripts/general/boss-farmer/farm-by-data.ts`. The boss names by number are a `guess`; the numbers are not.

## Sources

- **N.js**: the installed game's code (`app.asar` of 2026-12-20), read 2026-12-28.
- **Live**: read on the running game, 2026-12-28: away from any boss, and through two fights with Amarok at difficulty 2.
- **Pictures**: the game's own `Benter.png` and `BossHPReset1.png` to `5` from its asset pack, put together where the code places them. A Frame of the real fight has Repeat at the same place.

## Fields

| Key                                                          | Type / unit                 | Meaning                                                                                                                                                                                                                                                                             | How we know | Confidence | Checked    |
| ------------------------------------------------------------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------- | ---------- |
| `BossInfo[b]`                                                | `[difficulty, HP, defence]` | Of boss b: difficulty 0 to 2, set at its door                                                                                                                                                                                                                                       | N.js, live  | game code  | 2026-12-28 |
| `CurrenciesOwned.KeysAll[b]` (running game)                  | int                         | Boss keys left. The Save's `CYKeysAll` is probably the same (`guess`)                                                                                                                                                                                                               | N.js, live  | game code  | 2026-12-28 |
| `CustomLists.BossDetails[b][3][difficulty]` (not a save key) | int                         | Keys a fight costs: 1, 5 and 30 for boss 0, 10 more for each next boss at the hardest                                                                                                                                                                                               | N.js, live  | game code  | 2026-12-28 |
| `BossHP` (not a save key)                                    | number                      | HP left                                                                                                                                                                                                                                                                             | N.js        | game code  | 2026-12-28 |
| `OptionsListAccount[195]`, `OptLacc[195]`                    | int                         | Gem points used today. A boss drops gems only below 600. ENTER adds 4; in a boss room **any** click from x 0 to 960, y 33 to 89 adds 4, also one that starts no fight                                                                                                               | N.js        | game code  | 2026-12-28 |
| `ActorEvents_167._GeneralInfo` (not a save key)              | list                        | `[12]` the place of the door's panel, `[20]` 1 when the boss is dead, `[21]` the strip of Repeat (0 none, 1 coming, 2 down), `[23]` 1 once Repeat was pressed, `[29]` how far the strip is moved to the right. In the script of `PixelHelperActor[2]`; made new when the room loads | N.js, live  | game code  | 2026-12-28 |

## Places

- Door: maps 27, 65, 113, 163, 211, with `MenuType2` 16 while its panel is open. Room: 29, 66, 114, 165, 214.
- ENTER: x 109 to 205, y 78 to 130 of the panel. Repeat: x 141 to 286 and `[29]`, y 33 to 89. In the game's own 960x540; a Frame has them 32 lower.
- Repeat works with nothing or only the attacks bar open, with enough keys, about 2 s after the kill. It loads the room again and takes the keys. ENTER does not work in Tempest Form.
- King Doot (map 69) and the Emperor (266) have rooms that work in another way. King Doot's costs one item, `Quest36`.
- Live at Amarok: ENTER and Repeat took 30 keys each and added 4 each to `OptionsListAccount[195]`. Repeat took a click 2.3 s after the kill, and the next fight was on within a second of it. `BossHP` goes below 0 at the kill. AUTO stays as it is when the room loads again.
