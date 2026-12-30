# Matching at any window size

Goal: the helper works on every PC, whatever its display scaling and window size. Decision and measurements: `docs/adr/0081-a-frame-is-won-back-from-a-window-of-any-size.md`.

| Issue                                    | State                                                         |
| ---------------------------------------- | ------------------------------------------------------------- |
| 01 Win a Frame back from a scaled window | built, tested here                                            |
| 02 Run it on a PC with a scaled display  | works at 150 % here; open: the PC that failed, other scalings |
| 03 Weigh a Sighting by the game's state  | open: not needed for 01                                       |
| 04 Tell the open screen from the picture | open: needs more of the screen layout                         |

`bench/` is the program behind the table in the ADR. It compares ways of matching on Frames of the same screen at many sizes. The Frames show character names, so they are not here: take new ones as `<screen>/<width>x<height>.png`, with a second `960x572b.png` taken last. Run it as `bench <frames> <assets> [ways] [sizes]`.
