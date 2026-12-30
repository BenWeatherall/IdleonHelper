# Making an installer

```bash
bun run installer          # one above the newest installer in artifacts/
bun run installer 0.80.0   # this version
```

It makes `artifacts/IdleonHelper-<version>-Setup.exe`, one file that another player double-clicks. It takes a few minutes, so an agent runs it in the background. It needs what `bun run package` needs, and Windows' own C# compiler and `tar`, which every Windows 10 and 11 has.

- **It builds the last commit of the branch you are on**, in a temporary copy. Uncommitted changes are listed and left out. This checkout and a running app are not touched, and `package.json` stays at 0.0.0 (ADR 0002).
- **It stops without an installer when a check fails**, and says where it kept the copy with its logs. It never writes over an installer that exists.
- **It installs nothing and sends nothing.** Handing the file over is the owner's to do.

## What it checks

- The types and the whole test suite, on the copy.
- The packaged app has the version, and its backend and images are the ones built. The packaged backend starts and passes its vision check.
- No packaged file holds this PC's folder paths or git's name or email.
- The one file unpacks to exactly what was packaged. The wrapper (`scripts/installer/Wrap.cs`) is tried with a stand-in Setup.exe: it unpacks, waits, passes the exit code on and cleans up.

It does **not** try a real install. Say so when you hand the file over.

## What to tell the player

- Uninstall 0.79.6 or older first: that was the Electron app, and this installs beside it, not over it. They may have to sign in and set their preferences again.
- The file is not signed, so Windows may warn: **More info**, then **Run anyway**.
- The app does not update itself (ADR 0002). The next version is installed by hand.
