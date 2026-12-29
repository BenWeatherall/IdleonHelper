# The Emperor is scored by loot per try and time per round

ADR 0077 scores a monster that dies in one hit. The Emperor does not, and its fights are limited by tries. From the game code (N.js):

- A kill rolls the drop table three times, with drop rate. **Multikill and AFK gains do nothing for a boss.** So loot per try is drop rate alone, and with limited tries the plain "drop rate" goal gets the most loot.
- The Emperor's HP is `135e12 * 1.52^kills` (`OptLacc[369]`). Every hit takes the character's normal damage off it; the fight has no time limit. A fight is as much shorter as damage is higher.
- Damage therefore buys time, or levels: `ln(damage ratio) / ln(1.52)`.
- The bosses of World 1 to 5 have at most 2 billion HP in the game's table and cost keys. A character that this app measures (damage over 1e18) kills them in one hit, so they need the drop rate goal and nothing else.

Two goals follow, next to "drop rate":

| Goal                   | Score                                |
| ---------------------- | ------------------------------------ |
| emperor drops per hour | drop rate / seconds of a whole round |
| boss damage            | damage                               |

## The fight is timed, not worked out

Hits per second and the talents' own multipliers are shown nowhere. The Emperor farmer times its own fights, from auto on to the first look that reads 0 HP on his bar, and the whole round around them. With the cards of the preset it fought with (measured by the Run of ADR 0076) that gives the time with any other cards. Without a timed fight the "per hour" goal says so; there is no guess.

## Limits

- The first live times are not to be trusted: the farmer then took "not seen for 5 s" for a kill, and left a fight that was not won. The scaling rests on the game code.
- All of a fight is taken to scale with damage. For fights of a few seconds that is too much, and drop rate is the better pick there.
- The Emperor heals 2% of its HP when its attack hits (game code). A fight that is far too long may never end; the model does not know that.
- Critical damage cards are not picked. The fight uses at most 5 times, and what is above that multiplies damage, but the stats show no more than 5.00x, so their worth cannot be read.
- Pushing makes each fight 1.52 times longer than the one before. "All tries" is for fights at one level, with the reset.
