# Cards

How many of each card the account has, and what the cards do for drop rate.

Sources:

- **N.js**: the installed Steam game's `resources/app.asar` (dated 2026-12-20), `distBuild/static/game/N.js`, read on 2026-12-25.
- **Live game**: the Cards screen and the player's stats of the owner's character, read on 2026-12-25.
- **Local save**: the card counts of the owner's account in the game's Local save, read on 2026-12-25.

| Key                     | Type / unit             | Meaning                                                                                                                                            | How we know                              | Confidence | Checked    |
| ----------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------- | ---------- |
| `Cards0[<monster>]`     | number, cards           | How many of the card were collected, by the game's monster id (`Boss6A` is Emperor). 0 is not collected. [Card level](#card-level) follows from it | N.js, `CardLv`; blank in the Sample Save | game code  | 2026-12-25 |
| `OptLacc[155]`, `[603]` | string, ids with commas | Cards that are at least level 6, and at least level 7                                                                                              | N.js, `CardLv` (`OptionsListAccount`)    | game code  | 2026-12-25 |
| `GemItemsPurchased[63]` | int                     | Card slots bought. An account can equip 4 cards and this many more. That it stops at 8 is `inferred` from the 8 places on the screen               | N.js, the Cards screen                   | game code  | 2026-12-25 |
| `Rift[0]`               | int                     | From 45 on cards have a level 6                                                                                                                    | N.js, `5starCards`                       | game code  | 2026-12-25 |
| `Spelunk[0][2]`         | int                     | From 1 on cards have one more level                                                                                                                | N.js, `6starCards`                       | game code  | 2026-12-25 |

| `Spelunk[18][21]` | int | Level of the Legend talent "Flopping a Full House": every equipped card gives 15% more a level | N.js, `LegendPTS_bonus`, `CardBonusS`; level 5 gives 1.75x in the live game | verified | 2026-12-25 |

## The Cards screen, in the running game

Read over the debug port, not from a **Save** (ADR 0123). Reader: `src/bun/game/cards.ts`; used by `cards-by-data.ts` in `src/bun/scripts/general/cards`. From N.js, read on 2026-12-29; the values are the owner's, read live that day with the screen closed. `G` is `_GenINFO` of `ActorEvents_312`, in `PixelHelperActor[6]`; it is no save key.

| Field                     | Meaning                                                                                                | Live           |
| ------------------------- | ------------------------------------------------------------------------------------------------------ | -------------- |
| `PlayerStuff[2]`          | The preset that is on, from 0                                                                          | 4              |
| `Cards[2]`                | The equipped cards by monster id, `B` for empty. 12 long; `G[48]` slots are in use                     | 8 slots        |
| `CardPreset[i]`           | The cards of the other presets. The one of the preset that is on is brought up to date when it is left | 7 long         |
| `G[122]`                  | Presets the player has                                                                                 | 5              |
| `Cards[3]`                | Map with one key, the text of the set that is on                                                       | `{%_Drop_Rate` |
| `G[23]`, `G[136]`         | The card whose details show, `Blank` for none; 1 when a click chose it, else the mouse is over it      | `Blank`, 0     |
| `G[29]`, `G[30]`, `G[34]` | Scroll of the list (0 to 338 - the last of `G[30]`), height of each row, first row of each category    | 0, 42 rows     |
| `G[109]`, `_CardSetXoff`  | Panel left of the list: 0 closed, 1 sets, 2 filters; where it is on its way, -314 when out             | 0, 0           |
| `G[111]`, `G[113][i][3]`  | Page of the sets, three to a page; level of set i, 0 when it cannot be on                              | 0              |

What a click does, in the game's own 960x540 (a Frame has it 32 lower):

- **List**, x 397 to 655, y 126 to 473: the row whose corner is the nearest, and column `floor((x - 404) / 31)`. The first click chooses an owned card. The next one on the same card equips it into the first empty slot, **or takes it out when it is equipped**. A drag of more than 5 px scrolls by as much.
- **Preset**, x 679 + 36 i to 714 + 36 i, y 207 to 266, only while no card's details show.
- **Slot**, x 669 to 937, y 291 to 460, 68 by 90: takes the card out. While a card's details show, x 872 to 937, y 420 to 454 is there instead: **it uses up a cardifier**, and with none opens the gem shop. The rest of that area turns drop filters on and off.
- **Sets**: the tab at x 341 to 393, y 119 to 194 slides the panel in. On it a set's button is x 304 to 369, y 310 + 46 i to 355 + 46 i, and turns the set on, or off when it is on. Pages: x 60 to 110 and 310 to 375, y 443 to 475.

## Card level

A card has level 1 from the first one, and level `s + 2` once its count is over `base * (s + 1 + floor(s / 3) + 16 * floor(s / 4) + 100 * floor(s / 5))^2`, for `s` from 0. `base` is the third field of the card's row in `CardStuff`. `s` stops at 3, one later with `Rift[0]` at 45, and one later with `Spelunk[0][2]`. `Boss3B` uses `1.5 * (s + 1 + floor(s / 3))^2`.

An equipped card gives its bonus times its level, times `1 + 0.15 * Spelunk[18][21]`. The Lab chips `card1` and `card2` double the first and the eighth slot. Checked in the live game: Emperor 5, Mister Brightside 5 and Minichief Spirit 2 are 106%, times 1.75 is 185.5%, and the Cards screen shows +185%.

A card set's level is the average level of all its cards, rounded down.

## Drop rate

Bonuses that work only while equipped, a level (N.js, `CardStuff` and `CardSets`):

| Card or set                               | Bonus                    |
| ----------------------------------------- | ------------------------ |
| Emperor                                   | +12%                     |
| Minichief Spirit                          | +8%                      |
| Mister Brightside, King Doot              | +6%                      |
| Crystal Carrot                            | +5%                      |
| Bop Box                                   | +3.5%                    |
| Giftmas Blobulyte, Mr Blueberry           | +3%                      |
| Mimic                                     | +2%                      |
| Coralcave Guardian, Mantaray, Ancientfish | +1% multi                |
| Events set                                | +7%                      |
| Bosses & Nightmares set                   | +6%, also damage and EXP |

The plain ones are added to the other drop rate bonuses; the three multi cards add up and then multiply the total. So 1% multi is worth more than a plain x% once the added part, `1 + sum / 100`, is over `x`.

### The added part, measured

`shown = rest * (part + cards' added / 100) * (1 + cards' multi / 100)` (N.js, `TotalStats("Drop_Rarity")`). `general.cardPresets.measureDropRate` reads two presets and solves it ([ADR 0076](../adr/0076-the-added-part-of-drop-rate-is-measured-with-two-presets.md)). The owner's character on 2026-12-25:

| Preset          | Cards' added | Cards' multi | Drop rate |
| --------------- | ------------ | ------------ | --------- |
| 4, damage cards | 0            | 0            | 357.43x   |
| 3               | +185%        | +1.7%        | 371.76x   |

The part is 83.5, and 81.4 to 85.8 with the rounding. So 1% multi is worth about 84% added there, and Mantaray at level 1 beats Mimic, which gives 14% at level 7, by six times.

With the owner's preset 5, "Drop Rate" (+329%, +1.7% multi), 378.04x was foretold and 378.05x is shown.

The stats show two decimals up to 999x and whole numbers above. The Cards screen rounds down, to 0.1 under 100%.

## Multikill, AFK gains and damage

From N.js (`OverkillStuffs`, `MultiKillTOTAL`, `AFKgainrates`, `DamageDealed`), on the owner's character at Emperor's Castle Doorstep on 2026-12-25:

| Preset  | Cards                                         | Multikill | Tier | Damage | AFK gains |
| ------- | --------------------------------------------- | --------- | ---- | ------ | --------- |
| 3 and 5 | none of these                                 | 41771%    | 38   | 2.95M  | 1241%     |
| 4       | +284% Total Damage, +71.7% Total Damage Multi | 42845%    | 39   | 6.25M  | 1241%     |
| 1       | +138% Multikill per tier, +56.8% Fighting AFK | 47024%    | 38   | 2.96M  | 1301%     |

- `multikill = floor(base + tier * (per tier + cards))`: 959% and 1074% there. 41771 + 38 x 138.25 = 47024, as shown.
- Tier `n` starts at the monster's HP times `2^n`, and `5^n` from map 300 on, where multikill is also squeezed. The most tiers are `49 + OptLacc[670]`.
- In the running game the AFK info has them exactly (reader: `src/bun/game/afk-info.ts`; from N.js, fields of `ActorEvents_116` in `PixelHelperActor[1]`, no save keys). `_GeneralINFO[91]` to `[94]`: multikill, tier, start of the tier, start of the next one, worked out when the AFK info opens. `_DummyList2[4]`: AFK gains as shown; `[9]` to `[11]`: start, end and value of the bar. They are the tier, the next tier and the damage only when the game gives a multikill. `_GeneralINFO[50]` is 1 until all is worked out again. `MonsterDefinitionsGET[AFKtarget].AFKtype` is what the character does.
- `_GeneralINFO[91]` to `[94]` are filled for a target that is not fought as well, and mean nothing then. Seen live on 2026-12-29: a character that mines Godshard had 52879 there, while the AFK info showed no multikill.
- A multikill needs twice the monster's HP as damage and an accuracy over 1.5 times its defence (N.js, `OverkillStuffs` 3).
- Damage from 1e18 on is shown divided by 1e18 in a font of its own. From 1e21 on numbers are written as `2.06e24`.
- World 7, read live on 2026-12-29 on map 301 against Equinox Broadbass. Tier 15 from 2.136e24 to 1.068e25, so five times:

  | Preset  | Damage    | Multikill | AFK gains |
  | ------- | --------- | --------- | --------- |
  | 3 and 5 | 3.4621e24 | 1806%     | 1325%     |
  | 1       | 3.4695e24 | 1847%     | 1385%     |
  | 2       | 3.4903e24 | 1806%     | 1357%     |
  | 4       | 7.5377e24 | 1806%     | 1325%     |

- The squeeze of World 7, for the base and for what a tier gives, each on its own: up to 20 as it is; from 20 `20 + (x - 20) / 1.1`; from 50 `47.3 + (x - 50) / 1.5`; from 100 `80.6 + (x - 100) / 5`; from 150 `90.6 + (x - 150) / 10`; from 200 `95.6 + (x - 200) / 20`; from 250 `98.14 + (x - 250) / 50`.
- The game keeps both parts as it last worked them out, squeezed: `DNSM.MKtzioDN2` is the base, `DNSM.MKtzioDN` what a tier gives. Live with preset 5: 112.048 and 112.938, and 112.048 + 15 x 112.938 = 1806. With the 138.25% of preset 1 that makes 1847, as shown.
- Total Damage Multi is a factor of its own. Total Damage is added to others, with a part of 12.2 there; the AFK gains' part is 11.8.
- Multikill multiplies only the monster's first drop that is no coin, no card and needs no quest, and drop rate multiplies all of them.

The scores that follow are in [ADR 0077](../adr/0077-farming-is-scored-by-what-a-kill-pays-not-by-one-stat.md).

## Bosses

From N.js, not tried in the live game unless it says so:

- `OptLacc[369]`: Emperor kills. Its HP is `135e12 * 1.52^kills`. The banner calls `kills + 1` the "Showdown". RESET on the banner takes one kill off, not all: the first click asks "Click again to lower current Showdown by one", the second does it. Seen live on 2026-12-25 (89 to 88).
- `OptLacc[370]`: Emperor tries, stored as `1 - tries`; entering a fight adds 1. A day takes off `1 + OptLacc[382]`, but not below minus the most tries, which is `5 + 6 * OptLacc[382]`, and 5 more with Emporium bonus 39.
- A kill rolls the drop table `Boss6` three times. Only drop rate multiplies it.
- The bar on top of the fight shows his HP as `2.03ê29/3.86ê29`. Seen live on 2026-12-25: it reads `0/3.86ê29` from the kill until the map is left, about 10 seconds later that time. Showdown 86 had 3.86e29 HP, as the formula says.
- Critical damage in a hit is at most 5 times. Damage itself is multiplied by `max(1, critical damage / 5)`.
- World 1 to 5 bosses cost 1, 5 or 30 to 70 keys by difficulty and have at most 2 billion HP.

The scores that follow are in [ADR 0078](../adr/0078-the-emperor-is-scored-by-loot-per-try-and-time-per-round.md).

## How the app picks cards

`src/shared/cards/catalogue-rows.ts` holds the game's whole card table. `bun scripts/build-card-catalogue.ts <game folder>` writes it again after a game update, with the pictures of new cards.

`pickCards` fills a preset with the best owned cards for one stat (`CARD_GOALS`), then with the preset's fixed cards. What it does not know:

- **The added part of drop rate** without cards, until it is measured. 15 is used, a `guess`. It only decides between the multi cards and the plain ones.
- **Whether the Lab chips are in use.** The two best cards go in the first and the eighth slot, which is right with and without them.
- **Card drop chance is no goal**: with one of the Vault's upgrades every owned card gives it without being equipped (N.js, `CardBonusS`).

The fixed cards of preset 5 are the owner's best of 2026-12-25, for when there is no Save with cards. Coralcave Guardian, Ancientfish and King Doot were not collected then.
