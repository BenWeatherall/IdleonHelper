# The helper keeps a model of the game and plans its way

_Builds on ADR 0079. Changes its rule 4 and ADR 0064's rule 1 for elements that are paired. Decided 2026-12-28. Built so far: the read of the drawn pictures, the recorder and the pairing. The first pairs are in `docs/game-data/open-screen.md`. Since then also the read of where the character is (`docs/game-data/whereabouts.md`), the route finder (`_shared/route/route.ts`) and the first trip, to the Sushi Station from any map (`game-nav/to-sushi-station.ts`). The trip ran on the live game once, on 2026-12-28. The second trip, to Construction (`game-nav/to-construction.ts`), ran there the same day. ADR 0200 made one `goTo` of all these trips: `goToTrader` and the like below are its ways in now, and Construction's is in `game-nav/location/panels.ts`._

Every **Script** finds its own way to its screen today, by images, fixed points and keys held for fixed times. From now on one model knows where the game is and how to get elsewhere: a Script asks for "Sushi Station open", and the helper finds the way there from any map.

1. _(Replaced by ADR 0200: one machine for the **Location**, with AUTO, the keys and the camera as attributes.)_ **Several small states, not one machine.** Map, position, **Open screen** and what lies over it are tracked apart. One machine would need a state for every mix of them.
2. **A move says four things**: what must be true before it, what to do, what is true after it, and what it costs. The route is the cheapest row of moves from here to the goal.
3. **The game says where it is, not the model.** After each move the state is read again. When it is not the one expected, the route is planned anew, up to a limit. "Cannot tell" stays an answer, and nothing is clicked on it.
4. **An element has two sources**: the game's own **Drawn picture**, and the image as before. Where only one can be had, it is used alone. Where both are had and disagree, nothing is clicked.
5. **It only reads the game.** Moves are clicks and keys, as a player's. None of the game's functions is called and no value is set.
6. **Clickable is a state too.** The game takes a click on a town button only while the button is fully drawn, no menu is open and the character may move. The model reads the same things.
7. **A world teleport costs an item.** The route counts it, prefers a free way, and logs each one spent. A Script says whether to go back afterwards, as leaving a map ends the farming there.

## How images and pictures are paired

The game keeps each picture it draws in a named place in its scripts: CODEX is `ActorEvents_29._UIbutton3`. The names stand in no list, so they are learned from the images we have. The recorder saves a **Frame** and the pictures drawn at that moment while the player opens screens. The pairing looks for each image on each Frame, and keeps the pictures that lie around it at the same offset every time.

- A pair belongs to a screen, as the game uses some places for different pictures.
- It counts after three visits that agree. One that was also drawn without its image, or that is only a part of a larger picture, is shown for review and not used by itself.
- Images that never pair stay images. Text and parts of a larger picture are such.

## The first trip

- `openStation` plans the trip first. When the game cannot tell, or three tries of a move change nothing, the images are the way as before. They keep the last word on whether the station is open.
- With no way that is allowed, it stops and does not try the images: they would teleport too, also with the relic that kills the character.
- One trip may use up one teleport. The game's own count says whether one was used.
- The button is placed by the game's data. Its label's image must be seen on it before the click (rule 4).

Live on 2026-12-28, at 960x572: from map 1 to the open station in 5.3 s, with one free teleport and one click on the button. The character arrived with the button in view. So the walk, a teleport that uses one up, and input that the game loses are tested on the simulator only.

## The second trip

- `openConstruction` plans it: CODEX, which takes the place of any open screen, then Quick Ref and Construction. It needs no teleport, so the character stays where it is.
- The game says which Quick Ref buttons it takes a click on (`docs/game-data/whereabouts.md`). The point is worked out from the game's own rule, as no image of that button is kept.
- CODEX is found by its image, as ATTACKS can cover it. A screen that is not known may be just that, so the trip leaves it to the images.
- What the trips share is in `game-nav/trip.ts`, and the way over Quick Ref to any feature in `game-nav/quick-ref-moves.ts`.

Live on 2026-12-28, at 960x572: from the open Sushi Station to Construction in 1.0 s, and back to the station in 1.0 s after it was closed. The first try failed: it closed the station with Escape, and the game dropped the key. So **whether the game takes keys is a state too** (`docs/game-input.md`): Escape and the walk are planned only while it does, and a click on CODEX gives it the focus where one is needed.

## The third trip

- `openFarming` plans it: close what is open, teleport to the World 6 town, walk until the farm is in the window, click it. The character walks the rest by itself. Collect Crops starts with it, and Bean Trading harvests with it.
- The game says whether the character is on its way. So a click that was lost is sent again after 3.5 s, and a long walk is waited for.
- The state is asked right before the click: with Farming open, the same click would harvest a plot.
- The farm's image cannot be asked for as the station's label is, as the character hides it when it stands there. Seen elsewhere, nothing is clicked; not seen, the game's place is used alone (rule 4).
- What the ways into a town share is in `game-nav/town-moves.ts`.

Live on 2026-12-29, at 960x572: from the World 1 town to open Farming in 10.5 s with 7 inputs, none sent twice. That took a click on CODEX for the keys, one free teleport, one walk of 1.3 s and one click on the farm. Closed again, it opened from beside the farm in 0.7 s with one click. Lost input, a teleport that uses one up, a walk from the far end of the town and AUTO on are tested on the simulator only.

## The fourth trip

- `goToTrader` plans it: close what is open, teleport to the Troll Broodnest, turn AUTO off, click Legumulyte's ledge at the bottom left.
- It is there when the character is on the ledge where a ticket it drops is his, by the game's own rule. It may still walk the last steps along it.

Live on 2026-12-29, at 960x572: from another map of World 6 to the ledge in 10.5 s with 6 inputs, then back to open Farming in 7.7 s with 7. Both teleports were free, no input was sent twice, and no plot, crop or bean changed. Legumulyte's feet were not seen by their image from the ledge. AUTO was off already. Lost input, AUTO on and a teleport that uses one up are tested on the simulator only.

## The fifth trip

- `goToSummoning` plans it: close what is open, teleport to the World 6 town, get the table in the window, click it. It opens at once.
- From the farm's platform the table is below the window: a click on the rope sends the character down first.

Live on 2026-12-29: from open Farming to open Summoning in 4.9 s with 4 inputs, down the rope, none sent twice. The teleport on this way was not tried live. The image by the table is of a figure 57 px beside it, so its place is reckoned from there.

## The shared panels

- Items, Map, Players, the Codex, its Quick Ref and Cards tabs, and Storage open by the data first (`game-nav/open-by-data.ts`), for every Script that uses the shared navigation. The images are the way when the game cannot tell or the data way fails.
- A button of the bar is clicked where the game draws it, once its image is seen there. A panel that the game has open is never clicked again, as that would close it.
- AUTO is read from the game. It is clicked only when its image shows the same state in the same place.
- Summoning and Collect Crops send no input while the game says that another screen is open. Grimoire, Tesseract and Compass are confirmed by the game after the skill is used.
- What lies inside a screen is still found by image or fixed point: cards, crops, traps, compass nodes and items. The sections below say what no longer is.

Live on 2026-12-28, at 960x572 on a busy map with AUTO on: all eight opened and closed in 32 s with 20 inputs, each in 0.8 to 2.5 s, and none was sent twice. The game and the image agreed on each screen and on AUTO. In the try before it the reads stopped at the Codex and the images went on after 19 s, probably because one answer took longer than the 300 ms allowed. Now an answer may take 1 s, and only three late ones in a row end the reading. The traps, Eagle Eye, Farming, Summoning, the weekly battle and the Grimoire were compared with their pictures the same day. All agreed but the Grimoire: a class skill's screen lies over the attacks, so `MenuType` stays 6, and the helper could not name it. It can now, but plans no way from there, since the bar has no buttons then. The Compass and the Tesseract are set the same way in the game's code. They and the Emperor were not opened yet.

A maximized Game window did not take the 960x572 of a Frame, and points would have landed elsewhere. ADR 0016 now says what the helper does about it.

## Why

- The ways are written many times over, and a screen is reached only from where its Script expects to start.
- The image way holds keys for fixed times and looks what came of it. The game knows the character's place and the button's.
- Pictures are placed in the game's own 960x540, whatever the size of the window.

## Considered Options

- **One state machine for everything.** Rejected: the states multiply, and most are never planned from.
- **Calling the game's own functions** to teleport or to open a screen. Rejected: that drives the game, which ADR 0011 and ADR 0079 rule out.
- **Click areas read from the game's code alone.** Exact, but about 600 of 1,680 are worked out as the game runs, and each must be found by hand. Kept for what does not pair.
- **Positions without names.** They break as soon as something moves.

## Consequences

- An update can rename or renumber the pictures. The pairs are then made again; until then the images carry on.
- Without the debug port there are no pictures, and every element is found by its image. The risk of the open port is the one in ADR 0079.
- Two ways stand side by side until the Scripts have moved, one at a time.
- Recorded Frames show character names. They stay in the app's data folder and never go into the repo.

## Inside a screen: Trapping

The game's code has, for each panel, the rectangle it tests a click against. That is a better source than the panel's picture and an offset, and Place Traps and Collect Traps now use it (docs/game-data/trapping.md). A button is clicked at the game's place, once its image is seen inside that rectangle and the state allows it. The state read afterwards says whether the click landed, and only a lost one is sent again. Trash All lies exactly on Collect All, so Collect Traps never clicks while Eagle Eye deletes. What was asked for is checked before anything is deleted. Without the debug port, or when the game stops answering, the images go on as before.

Live on 2026-12-28, with every click that deletes, places or collects refused: the drone's panel, two critters, characters 1 to 3 and back, all seven kinds of box with their times, and Eagle Eye in delete mode, in 9 s with 23 inputs. None was sent twice. Deleting, placing and collecting were not run live yet.

## Inside a screen: the Grimoire and the Tesseract

Their upgraders now ask the game which upgrade is in the first row and at what level each one is (docs/game-data/class-upgrades.md). Nothing is bought until the list has scrolled to the right row and the image of its button is seen in that row. A step goes up to its planned level, not by a number of clicks: levels bought since the plan was made are not bought again, and only clicks that did not land are sent again. When the game falls silent on the way the Script stops, as the images do not show what was bought. A click that shows more than 1.5 s late would still buy one level too many.

The Grimoire live on 2026-12-28, with every click on an UPGRADE button held back: opened from the attacks bar, nine upgrades brought into view from the first row to the last, each button where the game has it, and no click sent twice. With its clicks held back the Script tried three times, went on, and named both upgrades as short. Then, with the clicks let through, it bought two levels of one upgrade (105 to 107): one lot of two clicks, none sent again, no other level changed. Larger lots and a lost buying click were not seen live.

The Tesseract live the same day, with its buying clicks held back: eight upgrades brought into view, each button where the game has it, and no click sent on a locked upgrade, which has no button. Buying there was not run live.

## Inside a screen: the Compass

Its Script now asks the game where each upgrade lies on the map and which one is chosen (docs/game-data/compass.md), instead of going from image to image along a graph. It drags the map until the wanted upgrade is well inside the view, clicks it, and buys only when the game says that upgrade is chosen and the image of UPGRADE is seen where its panel has it. An open panel is closed before any drag, as a drag let go over UPGRADE can buy. Upgrades go by the game's own number, not by name: by name, "Tempest Accuracy..?" was taken for "Tempest Accuracy", and 14 upgrades had no image and were skipped. The images are kept for when the game cannot be asked.

Live on 2026-12-28, with every click on UPGRADE held back: 15 upgrades across the map chosen one after another in 12 s, with 21 drags, and a locked one left alone. The first try showed that the panel goes by the middle of an upgrade's picture, not its corner as read from the code: the button was 28 pixels off, and the image check let none of the wrong clicks through. After the fix the button was within 3 pixels of its image each time. Then, with the clicks let through, it bought two levels of "Tempest Accuracy..?" (20 to 22): one drag, one lot of two clicks, none sent again, no other level changed. Larger lots and a lost buying click were not seen live.

## Inside a screen: the boss fights

Boss Farmer now asks the game whether the boss is dead, whether Repeat takes a click and how many keys are left (docs/game-data/boss-fights.md). It counts a fight only when the keys were taken and the next one is on; before, a lost click or a lack of keys counted as a fight. It can start at the boss's door, which its page asked for but which had never worked, as the image it waited for is not there. Every way it can end early is now an error with its reason, where a missing Repeat used to end it as if done. King Doot and the Emperor stay with the image, as does a game that cannot be asked.

It turns AUTO on at the start of each fight, by the game's own state and the button's image, and off again after the last when it was found off.

Live on 2026-12-28, two fights with Amarok from its door: two clicks, both landed, 60 keys paid as expected. AUTO was not yet part of that run: the first fight began with it off, and it was not the script that turned it on. The AUTO part was then run by itself in the boss room: on, left alone when on, and off again, each with one click. In a third fight, begun with AUTO off, the script gave up at once: the game told of AUTO as soon as the room had loaded, but its button was not seen yet. It now waits up to 5 s for the button. A fourth fight, begun the same way, went through: AUTO on with one click 0.4 s after the room had loaded, the kill, and AUTO off again. Not live: a lost click, running out of keys, the other four bosses, and the way by images.

## Inside a screen: the Emperor

The W6 Boss Farmer now goes by the game's own state (docs/game-data/emperor.md): the banner, the fight and the way back by the map, a kill by the game's count of them, a lowered Showdown by the same count, and the tries left before each fight, where it went by the last Cloudsave. The climb ends when the character stands still on the line; it was a wait of 3 s. The banner, RESET and the line are still found by their images, and ENTER is clicked only when the banner is seen too. Without the game's answer the images do it all, as before.

AUTO's button is seen later than the game tells of AUTO once a map has loaded. `keepAuto` itself now waits up to 5 s for it, for every Script that uses it.

Tested on a stand-in with each click of a round lost in turn. Live on 2026-12-28, from the open banner: the Showdown lowered by one with two clicks, ENTER, the line and AUTO on, each with one click. The fight itself took well over an hour with a character that is barely strong enough. The Script's own steps were set on it again while it ran, and saw it to the end: the kill by the game's count (84 to 85), 5 s for the loot, AUTO off, and out by the portal with one click, back at the castle 4 s later. The last of the loot was picked up only after those 5 s, so the wait is now 8 s. On 2026-12-29 a stronger character went through the whole loop once, unbroken, without lowering the Showdown: from the closed banner to the kill 31 s after AUTO, 8 s for the loot, and back at the castle. Each step took one click but the way out: the first click on the portal did not get the character out within 7 s, the second did. Not live: giving up a fight.

A fight has no limit in time, but it is given up when his health has reached no new low for 30 minutes: AUTO off, out by the portal, and no other try is spent. His hits heal him 2% each, so his health swings. That fight stood near 90% after 9 minutes and looked like one without an end; later it went from 70% up to 79% and down to 52% within 5 minutes, about 3 of them without a new low. After that it came down to 2.4%, back up to about 17%, and to 0, once with almost 15 minutes between two new lows. So 3 minutes, the first plan, would have left it early, and 15 only just not. The 30 are a choice from this one fight. Without the game's answer there is no such check: the digits of the bar are too coarse, and misread too often.

## Inside a screen: Farming

Collecting crops now goes by the game's own state (docs/game-data/farming.md): which plots are grown, their overgrowth, and whether a click on them harvests. It asks before each click, and waits while Farming is closed, a tool is chosen in the bag or the crop info is open, as a click then digs the crop up or locks it. A plot is clicked again only when it still reads as before 1.5 s later, five times at most. The bag is looked for by its image once each time the screen opens. The points are the middle of where the game counts a click for each plot.

This also mends two faults of the way by images, which reads the overgrowth labels: a grown plot at 1x has none, so ">= 0x" left it, and 2x and 4x were raised to 8x. Without the game's answer that way still runs, faults included.

Live on 2026-12-29, one plot at ">= 262144x", with a click on any other refused: one click, and 131 ms later the plot read as harvested. No other plot was harvested. The test was not run on a lost click, a chosen tool, a Medal plot or several plots at once.

## Inside a screen: Bean Trading

- Get Tickets and Trade Crops go by the slots of the bag and Storage as the game has them (`docs/game-data/bags.md`). The images are the way without the debug port.
- Get Tickets reads before every step and makes the one that is missing, so a step that was lost is made again. Small slots stay as the player has them. The OK of the box is the image that must agree.
- Trade Crops drops a ticket only when four things hold: it is alone in its slot, its image is seen there, crops are in stock, and the character stands on the ledge, asked right before the drag. The trade is there when the beans have risen. A ticket that brings none stops the Script, so at most one is lost.
- It skips plots that are not grown, where the images clicked each in turn and gave a ticket for nothing. When no grown plot is left, the other tickets are kept. Grown Medal plots are harvested first, as a trade sets them back.

The bag, Storage and the way to the ledge and back were read or gone live on 2026-12-29. Taking and trading tickets is tested on simulators only: the character had no ticket.

## Inside a screen: Summoning

- Both Scripts go by the state of the match as the game has it (`docs/game-data/summoning.md`). The images are the way without the debug port.
- Endless opens Summoning from anywhere, chooses Endless, begins, places units and opens the chest. The images must agree on Endless and on Begin Match before they are clicked.
- A loss stops the Script. A match takes one of three tries and only a win gives it back. The images' way waited for a chest that a loss never brings, and clicked on without end; it now stops too, when Begin Match comes back.
- With no match left nothing is clicked, as Begin Match would open the Gem Shop.
- Another opponent's board is closed when its match has not begun; one that is on is left alone.
- The game is asked after every 10 clicks, not 50, so the win is seen sooner.

- After the chest the game often closes the opponents too, by where the character stands. Endless then opens Summoning again.

Live on 2026-12-29 one Endless match was begun, won and its chest opened, with no input sent twice. The Script then stopped, as it took the closed opponents for a fault; that was put right after, and Summoning opened again from there with one click. Later that day two matches in a row were won with that fix, from the open opponents: 23 inputs, and between the matches Summoning was opened again with one click in 0.4 s. A loss is tested on the simulator only.

## Inside a screen: the Weekly Battle

- The Script goes by the state of the battle as the game has it (`docs/game-data/weekly-battle.md`). There is no way without the debug port: the picks depend on every count of the battle.
- The picks are worked out by the app, for the most trophies, and no longer taken from a public sheet, which had stopped. The search looks ahead with the game's own rules, in a worker (ADR 0014).
- It opens the Weekly Battle from anywhere: a teleport to the World 2 town and one click on the boss. The boss is another one each week, so no image is a second source for that click. A wrong one only walks.
- A pick cannot be taken back. Its SELECT button must be seen where the game has it, the click is sent again only while the game shows no change, and the whole battle after it must be what the rules gave: turn, damage, trophies and every count. Else the Script stops.
- A battle that has begun is played on from where it is.
- When the battle is over, the first choice's button is its reset, once a day. It is clicked only when a new battle would give more trophies.
- The buttons are where the panel is: the trophy shop moves it to the side.

Live on 2026-12-29 the way went in two parts. The teleport from the World 6 town arrived, but the reads stopped there: the game most likely held still while it loaded, and the test's own watcher asked so often that one stall counted as three late answers. Such a stall now counts as one. From the town the rest took 5.3 s with 4 inputs, none sent twice, and the open choices were seen where the game has them. The same day the app planned that live battle from its fourth character in half a second: 29 more trophies and all five difficulties, and trying all 11,071 ways found none with more. Then it played it: 8 picks, the reset, and 11 picks of a second battle in 6 s. After each pick the game stood just as planned, and the trophies went from 53 to 82 and then 84. The whole way in one go and a skip were not run live yet.

## Inside a screen: the bubbles of Alchemy

**No longer built.** The Script this was for has gone; the Alchemy Script that took its place goes by the picture and the Save. The read of the tab is kept (`src/bun/game/alchemy.ts`), and no Script uses it.

- The game says which tab, page and panel are open and what level each bubble has (`docs/game-data/alchemy.md`). Each cauldron is turned straight to the page of the bubble, one page a time, and no longer through all of them in search of a picture.
- A bubble and UPGRADE are clicked where the game has them, once their images are seen there.
- UPGRADE is clicked in lots of 20, up to 100 for a bubble as before, and the level is read after each lot. Two lots in a row that give nothing mean that the bubble cannot be paid for now, which is no failure.
- A click on the Brewing tab closes a panel, and Escape is not used.
- Without the debug port the images are the way, as before.

Live on 2026-12-29, with every click on UPGRADE held back: from the map to the Brewing tab in 2 s with 2 inputs, then all 11 bubbles in 50 s with 45, none sent twice, and no level changed. The image of Warriors Rule was not seen, so it was not clicked; with a new image it was. Then three clicks on UPGRADE were let through: Grind Time rose by 4, no other level changed, and one click was lost, being too soon after the one before. The clicks are slower now; that was not run live yet.

## Inside a screen: Storage and candy

- Store Items and Candy go by the slots of the bag and the coins as the game has them (`docs/game-data/bags.md`). The images are the way without the debug port.
- Store Items clicks Deposit All and the coins' buttons once their images are seen where the game takes the click, and the items and coins then say whether it worked. Before, a lost click went unseen. A box that was left open is closed first. A click on the box is sent only while the box is open, as an item of Storage lies below it.
- Items with no room in Storage stay in the bag, and the log says how many. When none fits, the Script stops.
- Candy finds the candies on every page of the bag; the images saw the page in front only. After each the count must have fallen. When the game takes none in six tries, the Script stops, where the images' way held on without end.

The bag, Storage and coins were read live on 2026-12-29. Store Items then ran live, from the map: 3.7 s in all, all coins of the character went into Storage, and Storage was closed again. Its bag held only locked slots, so Deposit All was not clicked. Candy ran live in a town, where the game took none in six tries and the Script stopped as it should, and then on a map with a monster, limited by the test to one candy: one hold, 66 candies to 65, and the bag was opened again for the next. Store Items then put all 7 unlocked slots away in 1.7 s and left the 3 locked ones. A full Storage, a candy on another page of the bag and a lost click are tested on simulators only.

## Inside a screen: Cards

- Apply Preset, Select Preset and Measure Drop Rate go by the presets, slots, list and sets as the game has them (`docs/game-data/cards.md`). The images are the way without the debug port.
- Apply Preset changes only the slots that are wrong, where the images' way emptied the preset first. A preset that is right gets no input.
- The list is dragged by the way that is missing, and no longer from header to header. A card is clicked where the game has it, once its image is seen there.
- A slot is clicked only while the game shows no card's details, and high in the slot: they have a button there that uses up a cardifier.
- A second click on an equipped card takes it out, and one on a set that is on turns it off. So each is read right before its click.
- The numbers that Measure Drop Rate works with, and the screens it reads them from, still go by the picture.

Live on 2026-12-29, with the Scripts' own functions in a guarded harness, from the map: preset 4 and its set, then preset 5 and its set, took 4 s with the way in. Another card in the last slot of preset 5, and the first one back from the end of the list, took 3 s. No input was lost, each image was where the game had it, and all ended as it began. Measure Drop Rate, started through the app on the same day, went through all five presets in 22 s, measured the added part of drop rate as 83.4 (82.2 to 84.7), and ended on the preset it began with. Its farming half was not measured, as that character was mining. Since then it asks the game what the character does, and says so before it opens the AFK info; the numbers there come from the game too (`src/bun/game/afk-info.ts`). Live with a character that fights on map 301 (World 7), it read the AFK info with each of five presets, was done in 20 s and ended on the preset it began with. World 7 was still refused then. It is measured since: the same run on 2026-12-29, 18 s, gave multikill 112% and 990% per tier before the squeeze, and an added part of 12.6 for AFK gains and 10.6 for damage. Worlds 1 to 6 have not been measured live by these numbers yet. Not live yet: the filters panel in the way, a lost input, and the other two Scripts started from the app.

## Inside a screen: Research

Written before ADR 0111 and ADR 0113. A Run no longer goes back to its map and there is no `auto` mode: what is said below of either no longer holds. The map the character starts from is still the game's own, for every Script that goes by `goAway`.

- All modes go by the squares, Grid shapes, Lenses, finds and rolls as the game has them (`docs/game-data/research.md`). They have the form the Save has them in, so what the game says takes the place of a newer Save, and gives way to a later one.
- So no Run waits up to 5 minutes for a Save while the game tells: not at the start, not after a move that went wrong, and not to know a find from a miss. The map to come back to is the game's own too, while it plays the Save's character, and the world map's title must name it. Of another character the Save's worlds would not hold, so then a newer Save is waited for.
- A level below the Save's, or more than 5 above it, is taken for another character: then the Save counts.
- A Lens drag is judged by where the game has the Lens, and goes on from where a lost end left it, at most three drags. The panels are no longer hovered for that.
- A Grid shape is judged by its place and by the squares it owns. The total rate on screen must still fit.
- UPGRADE is clicked only while the game and the panel name the same square and level, and the points are still read on screen. A roll is sent only while both show the same Observation and the same rolls left.
- The desk is clicked where its image is, near where the game has it, or where the game has it when the character hides the image.
- Without the debug port all goes by the images and the Save, as before.

Live on 2026-12-30, with the Scripts' own functions in a guarded harness, from map 301 and back in 44 s: the desk opened the screen at one click, 29 s after the start, 13 s of it the walk left until the desk was in view. Square 48 was selected and let go, read alike by the game and the panel. A Lens went to the clipboard and back in 0.3 s each way, one drag each. A Grid shape went 10 px away and back in 1.7 s and 1.1 s, one drag and one press each; squares changed hands and came back. The Additive part measured by the way out (331.1 percent points) predicted the rate after the way back to the digit (47,604,966). No input was lost, and levels, owners, Lenses, shapes, rolls, map and AUTO ended as they began.

Live on 2026-12-30, Buy mode run by the app: square 72 to level 4 and square 93 to level 3 for the 2 points there were, one UPGRADE click each. The first gave a Lens and the game closed the screen by itself, as expected; the Script opened it again, read the level and the points, and went on. Of the 166 s, 113 were a wait for a newer Save, since the last one had the character on another map. The map is asked of the game since, which has not been run live yet.

Live on 2026-12-30, Lenses mode run by the app, 47 s: four Lenses moved with one drag each in 1.7 s, the new Kaleidoscope among them, and the rate on screen went from 57,606,597 to 69,778,188. One click on AUTO did not show within its 2 s, and the second did. The Save was a new one this time, so whether the game's own map saves the wait was not put to the test.

Live on 2026-12-30, `shapes` mode run by the app, 47 s: it moved the Purple Diamond away and back, one drag and one press each, to measure the Additive part (331.1 percent points, as the harness had measured it with another shape), and found every Grid shape already where its plan wants it. The layout and the squares ended as they began.

Live on 2026-12-30, `observations` mode run by the app, 27 s: six rolls at Treeception (map 18), one click each and about 1.3 s apart, all missed. After each click the game had one roll less and one miss more at once, and the Script told the miss from it. The panel shown and gone read right too.

Not live yet: a find, a lost click or drag on the Research screen, the trip with an old Save, and `auto` started from the app.

## Inside a screen: the Sushi Station

Written before ADR 0119, which put Cook, Organize and Upgrade in the place of Auto. They go by the game's own state as Auto did; the live runs below were of Auto.

- All modes go by the Board, Plates, Fires, fuel, bucks, Cook tier, Shaker uses, upgrades and Knowledge as the game has them (`docs/game-data/sushi-station.md`). At the start of a Run they take the place of the Save's, and of all Auto counted since it.
- The Board needs no label to be read, so no Slot is Unreadable, and a drag is judged by the change in the game itself. The screen is looked at too where nothing else says that input reaches the Board: at the first read, after shopping and Slot moves, and after a drag that changed nothing. It gets 2 s to show the same Board. If it does not, the Run goes by the images from there on.
- The fuel and the bucks are the game's own numbers, not the rounded ones on screen (ADR 0041, 0047). The fuel clock stays for the time between two reads.
- A tab, the glove, Tier Vision, a Fire and an UPGRADE are clicked again only while the game shows that the click did not land, at most three times. A Cook that shows no sushi though the game has the fuel is tried again.
- The shop's rows open by the Research level of the character in play. A row is clicked only while the game and the scrollbar handle show the same top row, and a purchase is the level gone up in the game.
- Doubler mode can be seen and turned off. No image of it was ever captured.
- A Shaker whose count on screen is another than the game's is not used. A use that costs nothing is still told by the picture.
- The cleanup after a Run that was stopped turns MOVE off by the image, as before.
- Without the debug port all goes by the images and the Save, as before.

Live on 2026-12-30: Merge mode from map 301, the way in included, 64 Merges in 15 s on the open station with no re-plan and no word of a Board on screen other than the game's. Its first run ended with 8 sushi, no two alike. Park mode, the same day: 6 Move/Swaps, no re-plan; the Plates and Fires were as it wants them, so none was changed. The way in failed there by the game's data and went by the images, for the button's `hover` had no click before it (`docs/game-input.md`); with one it opened 5 of 5 times in 1 s. One Auto Cycle, 2026-12-30, with Shakers, shop, Fires and the Cook tier's pick off: 105 Cooks, 61 Merges and 276 Wind lifts in 72 s, each chain as predicted, a Knowledge level taken, and the fuel clock within 0.8 % of the game's fuel at its re-read. Upgrade mode, the same day: the gate by the game's level, one click on the row, one level more in the game, 2.1 s with the way in. Not live yet: a sushi cleared off a Slot before a Slot move, and Wind mode.

The shop's scroll, the same day, with the Script's own functions in a guarded harness from map 300: ten rows in turn (1, 6, 7, 20, 33, 39, 40, 25, 2, 0), one click on the scrollbar and about 0.3 s each, the game and the handle's image agreeing every time. Nothing was bought. A lost scrollbar click has not been seen live.

One Auto Cycle with Shakers, 2026-12-30, with shop, Fires and the Cook tier's pick off, 61 s from map 300: 89 Cooks, 48 Merges, 426 Wind lifts, every chain as predicted. One click each, and the game's count went 6 to 5 for each: Salt lifted the 90 sushi it was sure of within 0.13 s, Pepper gave no Perfecto in 14 rolls, and Saffron paid 1.75e31, one hour of bucks. A free use and a lost click have not been seen live.

One Auto Cycle with Fires and the Cook tier's pick, 2026-12-30, with Shakers and shop off, 89 s from map 300: 66 Cooks, 66 Merges, 795 Wind lifts, all 62 chains as predicted, two Knowledge levels taken. The Fires were as the rule wants them and the pick was the Tier already set, so neither was changed. Of 27 Swaps sent back to back, some did not land; the read showed six Slots other than predicted, four Swaps were sent again, and the Board was then right. That is the first lost input seen and made good live at the station.

A Fire, the same day, with the Script's own `readFires` and `setFires` in a guarded harness from map 300: column 8 from orange to green with one click in 0.16 s, and back through blue with two in 0.21 s, the game and the flames' colours agreeing on all 15 each time.

A Slot move, the same day, with the Script's own `arrangeSlots` in a guarded harness from map 300: the last Slot, emptied by one Merge, was moved one place right by the test, and the Script planned one Slot move, turned MOVE on, moved it back with one drag and turned MOVE off, 0.6 s in all, the Plates then as before. A full Board leaves every Slot move for later, for only an empty Slot moves; a Cycle that ends full can therefore not mend its layout.
