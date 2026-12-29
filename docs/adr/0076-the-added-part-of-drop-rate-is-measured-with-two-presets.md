# The added part of drop rate is measured with two presets, not added up

To pick cards for **drop rate** the app has to weigh the multi cards, which multiply the total, against the plain ones, which are added to the other bonuses. That takes one number: the added part, `1 + every other added bonus / 100`. It has dozens of sources across the game, and some are not in a **Save**, so adding them up would go wrong with each game update (as with the Research multiplier, ADR 0051).

The game shows the total next to the Talents, and what the equipped cards give on the Cards screen. Since

`shown = rest * (part + cards' added / 100) * (1 + cards' multi / 100)`,

two line-ups with a different "Total Drop Rate" give both `part` and `rest`. `src/shared/cards/drop-rate-model.ts` solves it, with the bounds that follow from the rounding on the screen. If the bounds are further apart than half, the measurement is refused.

## How a Run measures

- **It uses the player's own presets and moves no card.** It reads the totals of every preset, takes the one that differs most from the one that is on, reads the drop rate with it and again with the first one. The first one is on again at the end, also after a failure.
- **The cards' part is read from the screen too**, not from the Save: a Save can be older than the last change, and the screen has the Legend talent and the Lab chips in it already.
- **A stopped Run may leave the other preset on.** Its Game takes no more input, and a blind click where the presets are can land on a talent when the Talents are open. The log says so.

## What is kept

The number stays while the app runs, and is forgotten when another character comes into play after the Queue was blocked. The app does not notice a character the player changes by hand, so the page says when it was measured. Without a measurement a guess of 15 is used.

## Limits

- Under 5x the game can lift the added part up to 5 with a Lab chip, and the formula does not hold.
- It needs two presets that differ in "Total Drop Rate". With none the Run says so.
- The card set that is on is part of what is measured. A few percent against the whole, it is not told apart.
