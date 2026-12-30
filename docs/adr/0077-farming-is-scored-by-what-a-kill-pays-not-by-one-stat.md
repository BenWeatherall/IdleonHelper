# Farming is scored by what a kill pays, not by one stat

A preset for farming can hold cards for drop rate, multikill, AFK gains and damage. They multiply each other, so the best card for one stat says little. The app scores a whole line-up by what it farms. What counts depends on what the player is after (game code, the numbers checked in the live game on 2026-12-25):

| Goal                       | Score                                         |
| -------------------------- | --------------------------------------------- |
| rare drops, playing        | drop rate (the plain "drop rate" goal)        |
| rare drops, away           | drop rate x AFK gains                         |
| the main material, playing | drop rate x (1 + multikill / 100)             |
| the main material, away    | drop rate x (1 + multikill / 100) x AFK gains |

**Multikill does not multiply rare drops.** The game multiplies only the monster's first drop that is no coin, no card and needs no quest. And a character that kills in one hit already has every kill the map gives, so more damage is no more kills. Damage pays only through the multikill tier, which goes up by one each time the damage doubles.

## What is measured

The Run of ADR 0076 also opens the AFK info with every preset. From the multikill, the tier, the damage with the next tier's, and the AFK gains it works out what they are without cards (`src/shared/cards/farm-model.ts`). It is measured on the map the character stands on, and holds for that map only.

`pickFarmCards` then tries every split of the slots over the kinds of cards, and every card set. That finds a damage card that just reaches the next tier, which adding one card at a time would miss. It takes a few milliseconds.

If the AFK info cannot be used the drop rate is kept and the log says why. The farming goals then ask for a measurement; there is no guess for them.

## Limits

- **World 7 needs the game's own numbers.** A tier there takes five times the damage, and the game squeezes both parts of the multikill (from map 300 on; N.js, `MultiKill_perTier`). Cards count before the squeeze, so 138% more per tier comes to about 2.8%. The picture shows neither part, so without the debug port World 7 is refused.
- **A monster that takes more than one hit is refused**: it gives no multikill, and there damage does mean more kills. Damage under 1e18 is shown in another font, and is refused too when the game cannot be asked for its numbers (ADR 0123).
- The card set that was on is in the measured numbers, and is counted twice when it is picked again. That is about 2% on the gain, and can only tip a close call between two sets.
- Cards for all stats, critical hits or base damage also change damage. They are not picked, and shift the measured damage by less than 1%.
