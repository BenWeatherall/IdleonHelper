# 02 Run it on a PC with a scaled display

State: works at 150 % on the owner's PC (2026-12-30). Open: the PC on which the helper failed, and 125, 175 and 200 %.

1. Note Windows' display scaling (Settings, System, Display, Scale).
2. Start a Script that opens a panel, and look for the log lines that begin with `Game window`. The first names the size, the title bar, the scale and the misfit. A misfit under 0.05 is good; 0.003 to 0.01 was usual here.
3. The second should say `the picture stands in it pixel for pixel`. Then every reader gets the game's own pixels. If it says that the picture does not, note the title bar from the first line: images and text work, but Minehead and what else goes by exact colours will not.
4. If the display scaling there is 100 %, the cause is another one: the window is then left at 960x572 as before, and this change does not help. Then the title bar must be measured at 100 % too.
