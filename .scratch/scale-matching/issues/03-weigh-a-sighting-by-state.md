# 03 Weigh a Sighting by the game's state

State: open. An idea of the owner's: a match counts for more in the state and place where it is expected.

What is known: with the picture won back, scores of right and wrong images did not overlap (lowest right 0.953, highest wrong at the same place 0.857, 183 places). Weighing changes nothing there. It can help where images are nearly the same, and where a threshold is low on purpose, such as AUTO at 0.85.

How it could work: chance of a Sighting = how likely the score is for a right image against a wrong one, times how likely the Target is in this state. The state is there already when the debug port is on (`openScreen`, `whereabouts`, ADR 0080), from wherever the game is. "Cannot tell" must leave the score as it is.

First step: collect the scores of near misses from real Runs, and see whether any fall between 0.86 and 0.95. Without such cases this is not worth building.
