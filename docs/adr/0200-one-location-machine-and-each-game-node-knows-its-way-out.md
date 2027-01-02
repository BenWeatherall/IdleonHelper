# One location machine, and each game-node knows its way out

_Replaces rule 1 of ADR 0123 (several small states, not one machine). Its other rules stand. Amends how ADR 0123's trips close a screen. Decided 2027-01-01. Built so far: `goTo` in `game-nav/location/go-to.ts`, with every way that ADR 0123 planned: the shared panels, Construction, the Sushi Station, Farming, Summoning, the Weekly Battle and Legumulyte's ledge; and the ways out, in `location/exits.ts`. Every **Game-node** the helper has a name for has a way in. The **Scripts** go by these ways, and by the images when those cannot tell. Six have a machine inside them: Construction, the Sushi Station, Alchemy, Research, Minehead and Summoning. The older ways that were there twice are gone. All of it is one graph since stage 8 (`location/graph.ts`)._

ADR 0123 gave each trip its own list of moves. A place that one trip knows is unknown to the next, AUTO is part of the state of one trip, and what is open is closed with Escape, whatever it is. One machine was rejected because "the states multiply". They do only when AUTO, the keys and the camera count as states. They do not.

## The decision

1. **One machine knows the Location**: the map the character is on, and the **Game-node** open over it, if any. Leaving the **Game-node** leads back to that same map.
2. **A self-contained part of the game is one Game-node**, such as the Sushi Station, Construction or Alchemy. The location machine does not see inside it.
3. **An edge into a Game-node starts anywhere or on a certain map.** By the Codex or the attacks it starts anywhere, and no teleport is planned. By a thing on a map it starts on that map. A **Game-node** can have several edges in: the Sushi Station opens in the World 7 town and at Sushi Perimeter.
4. **AUTO, the camera and the teleports left are attributes, not states.** An edge or a **Game-node** says what it needs, such as AUTO off, and that is seen to right before it acts. They never make two places out of one.
5. **A walk, a rope and a look for a button are steps of an edge**, not places.
6. **Every Game-node can say whether it is open, and has a way out from each state inside it.** The way out answers "out", "blocked" with the reason, or "cannot tell". Going from one **Game-node** to another always takes the first one's way out.
7. **A change of the map closes the Game-node.** The character is on the bare map then, whatever was open. A mode in it is still turned off first, so its way out comes before a teleport.
8. **A Game-node may have a machine of its own** for its tabs, panels and modes. Only that machine moves inside it.

## What follows

- **One graph, the same for every trip** (`location/graph.ts`): all places, and all edges between them. A trip names only where it ends. `goTo` reads where the character is, finds the fastest row of edges with Dijkstra's algorithm, makes the first one, and starts over from what it reads then. So no trip has a list of its own.
- **An edge says itself where it starts from**, what it needs and what it costs. The way out of what is open, the teleports and AUTO are written once, for all.
- **The costs are seconds**, as measured live (`COST` in `game-nav/town-moves.ts`); a walk costs by how far it is. Only a teleport that is used up costs more than its time, so a longer way that is free goes first, such as by a town.
- **Every map is a place, but only some are worth a teleport**: the towns, and the maps where something starts. Nothing starts on the others, so to go by one of them is never faster. Portals are no edges yet; with them that changes.
- **To plan takes 1 to 2 ms** for about 500 places (7 ms the first time), so it needs no worker (ADR 0014).
- **One Escape closes whatever is open, and asks nothing** (`docs/game-data/open-screen.md`). So a way out adds only what Escape does not know: what forbids it, what to put right first, and the node's own button, which needs no keys. A screen with no way out of its own, and one the helper has no name for, is left by Escape.
- **Nobody takes a way out's word.** It sends its input, and "out" is what the next read of the **Location** says. "Blocked" and "cannot tell" both end the trip before any input, as "barred": the images are not tried then, as they would click.
- **The Codex is not left on the way to what opens from it.**
- **Blocked is an answer, not a failure to hide.** An unfinished Minehead game takes every click, so its way out says so and gives nothing up. A Summoning match under way and the Emperor's fight do the same.
- **Legumulyte's ledge is a spot on a map**, not a **Game-node**: nothing opens there. The Emperor's fight is a map of its own.
- **MOVE is not left on** in the Sushi Station: the way out turns it off. An Escape does not. Trash in Construction needs nothing: the game turns it off when Construction is opened again (ADR 0084).
- **The trap boxes are inside the trap drone's Game-node**: they open from its panel, once a critter is chosen there.
- **A skill's screen opens from anywhere**, by the attack bar of the character in play. One that does not have the skill there is told so, before any input.
- **The machine inside** is one list of moves per **Game-node**, in its own `inside.ts`: what each move needs, what it brings about, and its click. `_shared/route/inside.ts` goes along it with the same planner as the **Location**. It reads before and after each click, sends a lost one again up to three times, and sends none while the state does not read.
- **What is not in it**: the pages of the Spare places and of the Bubbles, what the Cogs show, and the panels of the traps. Each has a loop of its own that was fitted to what the game does there, such as two turns on one click. Nor is a match or a game that is played.
- **MOVE can be on behind another tab** of the Sushi Station, where its glove is not. The way out goes to the SUSHI tab first then.
- **A Script that had to be on the spot before spends no teleport now either**: Minehead, Research, the traps and the Emperor go only where the way is free.
- **No file of the ways imports them in a circle**, or it depends on what is loaded first whether the app starts. A test looks for it.
- Leaving first costs about one input more than letting the Codex take the open screen's place.

## Which Game-nodes start anywhere

Read in the game's code on 2027-01-01, all 14 buttons of Quick Ref: `docs/game-data/whereabouts.md`. Of the parts our **Scripts** use, only Storage, Alchemy and Construction have one. Farming, Summoning, the Weekly Battle, the Sushi Station, Research and Minehead open only from things on certain maps, so their teleports stay.

## Considered Options

- **Keep a list of moves for each trip.** Rejected: each new place is written again for every trip, and no trip can start from another's screen in a way made for that screen.
- **One machine with every tab and mode in it.** Rejected: that is where the states multiply.
- **Let the Codex take the place of the open screen.** Faster by about one input. Rejected: a mode could stay on.

## Consequences

- The planner (`_shared/route/route.ts`) stays. The lists of the trips and of the shared panels are edges of the one graph now.
- A test asks of every **Game-node**: can it be entered, can it be left from each state, and can each other one be reached from it.
- The ways to change the map are one: `teleportTo` in `game-nav/teleport.ts`. It clicks TELEPORT only once the world map names the map wanted, and reads that by images, so it serves without the debug port too.
- **It learns from the world map how many worlds are open**: the highest has the top tab, and the title names a map of the tab that is shown. To take them for seven picked the wrong tab for a character with fewer.
- Without the debug port the images are the way, as before. What they look for in a town, such as the farm or the Sushi Station's label, stays with the **Scripts** that open it.

## Tried live

On 2027-01-01, through `goTo`, with free teleports only: the Sushi Station, Construction, Farming, Summoning by the rope, Legumulyte's ledge, the Weekly Battle and Storage in one row over four maps, 34 s, no input sent twice. Alchemy, Cards, Map and Players, a teleport that uses one up, AUTO on, lost keys and lost input were tried on the simulator only.

The same day the ways out, each at the first input: Items, Map, Players, the Codex, Storage, Alchemy, Construction, the Sushi Station, Farming, Summoning and the Weekly Battle, in about half a second each, where Escape with a look for the game menu took two. Research and Minehead (with no game standing) by their own buttons, as quickly. Not tried live: a blocked way out, MOVE on, the Grimoire, the Compass and Eagle Eye.

The same day the ways into the last ones, with free teleports: the trap drone (also from the lowest floor), the Emperor's banner (also with AUTO on), Minehead, Research, the attacks, the Tesseract (also from another page of the bar), the game menu and the AFK info, 13 in a row over three maps in 40 s. Their ways out too. Not tried live: the Grimoire, the Compass and Eagle Eye, which the character in play does not have.

The same day the machines inside, each from tab to tab and then left from an inner one: Construction, Alchemy, Research, Minehead, the Sushi Station with MOVE on behind its UPGRADE tab, and the board of Endless with no match begun. The **Scripts'** own ways to Minehead, Research, the Emperor's banner, the trap drone and the Tesseract too. Not tried live: those to the Compass, Eagle Eye and the AFK info.

After the older ways were gone, the same day, in one row: Farming, Summoning by the rope, the Weekly Battle, Storage, Cards, Alchemy, Legumulyte's ledge, Research, the Emperor's banner, the trap drone and the Codex, in 48 s. By the images alone, with the game's own state kept from the **Script**: the Sushi Station from another world, and Farming in its town. Not tried live: a character with fewer worlds, and Summoning, Minehead and the crop trade by the images alone.

As one graph, the same day, in one row from map 310: the Codex, Cards, Farming, Summoning by the rope, the Sushi Station, Minehead, Research, Legumulyte's ledge and back, over four maps in 30 s, with free teleports and no input sent twice. From the Codex to Cards it went by the tab, with no way out first. After Summoning closed, Storage stood open, though nothing here had asked for it; it was left like any other screen. Why it opened is unknown. Not tried live: a way by a free town, and a move that fails.
