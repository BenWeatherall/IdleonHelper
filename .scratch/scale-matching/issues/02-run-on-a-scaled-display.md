# 02 Run it on a PC with a scaled display

State: open. Needs the PC on which the helper failed.

1. Note Windows' display scaling (Settings, System, Display, Scale).
2. Start a Script that opens a panel, and look for the log line that begins with `Game window`. It names the size, the title bar, the scale and the misfit. A misfit under 0.05 is good; 0.003 to 0.01 was usual here.
3. If the display scaling there is 100 %, the cause is another one: the window is then left at 960x572 as before, and this change does not help. Then the title bar must be measured at 100 % too.
4. Run one Script whose timing matters, as a Frame takes about 70 ms there.
5. Check the numbers and names that Scripts read there. On won-back Frames 74 to 97 % of the swept text lines were identical (ADR 0081), and the cause of the rest is unknown.
