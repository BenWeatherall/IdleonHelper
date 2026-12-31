# The game says which screen is open, when its debug port is on

_Amends ADR 0011, which rejected reading the running game's memory, and ADR 0064 on how a Script knows its screen. Tried on the live game on 2026-12-28: Construction opened in 1.2 s, went to the Cogs tab and back, and closed, with 5 clicks and none lost. The Codex opened on Quick Ref then, so the click on that tab was not tried live. The state reads the same with the window maximized (3440x1400 page): a test script that scaled the click points and used no pictures took the same steps, 5 clicks, none lost. The app itself still sets the window to 960x572 at each Frame, and its click points are for that size only._

The game is an Electron app that draws to a canvas, so the only way to see a screen from outside was the picture. Its own state says it in plain numbers (`MenuType`, `MenuType2`). Started with `--remote-debugging-port=43917` in Steam's launch options, its page answers on a local debug port, and the app reads those numbers there. `Game.openScreen()` gives a Script the **Open screen**, or null for "cannot tell".

1. **It is optional.** Without the launch option every answer is null and the Scripts go by the picture, as before. The app does not set the option; the player does.
2. **It only reads.** The port could change the game too. `src/bun/game/open-screen.ts` is the one place that talks to it, sends a fixed handful of calls, and sets nothing. A test holds it to that.
3. **A number that is not known is "cannot tell"**, never "nothing open". Only screens seen live are named; `docs/game-data/open-screen.md` lists them.
4. **The picture has the last word before a click on a screen's own controls.** The game's state says nothing of what is drawn already or what lies over it, such as a **Lava message**. So the state replaces the search for images on the way, and the read of the open tab stays.
5. **It never holds a Script up**: 1 s for an answer. After a failure a read attaches again from 2 s on, and no Script waits for that for 30 s. So the game is found soon after it starts, starts again or has loaded a map for long, whichever of the two was started first.

Construction's way in and out is the first to use it.

## Why

- A read takes about 1 ms on a quiet map (up to 227 ms were seen on a busy one), against 23 ms for a Frame (ADR 0016) and the matching on top.
- It tells what the picture cannot. CODEX stays in view beside an open Construction, so a covered one read as closed.

What ADR 0011 said against it: that it needs changed launch options is true, and is why it is optional. That it drives the game is not: the reads change nothing.

## How it is reached

The engine is in no global. The page's own key listener was made in the closure that holds it, and a debugger can list what a function closes over. So the game's files and its script stay as they are. Attaching took 90 ms and 38 KB.

## Considered Options

- **The picture only.** Rejected as the only way, kept as the fallback.
- **The Local save.** It holds the same fields, up to about 3 minutes old.
- **Changing the game's script as it loads, or its files.** Not needed, and an update undoes the second.
- **Attaching to a game that runs without the port.** It would run code in the game's main process.
- **Trusting the state alone, with no picture.** Faster, but it clicks on what is covered or not drawn yet.

## Consequences

- **While the port is open, any program on the PC can control the game and its signed-in session.** The README says so where it names the option.
- What the game's rules say of this is **unknown**: none were found. Cheat tools use the same port.
- A game update can change a number or move a field. Then the answer is null, or wrong if a number gets a new meaning; the picture check before a click catches the latter.
- For some seconds after the game starts, and for about 2 s after a failed try, the answer is null.
- How long after the state changes the game takes a click is not measured. The way in waits 0.3 s, a guess that was enough the one time it was tried.
- Recordings keep the answers; older ones replay as "cannot tell".
