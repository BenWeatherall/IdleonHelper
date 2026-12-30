# A Frame is won back from a window of any size

_Amends ADR 0016, which made the window 960x572 on every PC. Tried on the live game on 2026-12-30, on a PC at 100 % display scaling with a backend that was told 150 %: five panels opened by image and click, three times over, none missed. **Not yet run on a PC whose display is really scaled.**_

The game draws its picture at 960x540 below its own title bar. Windows' display scaling makes that title bar taller. In a window of 960x572 the picture then gets less than 540 rows, so the game shrinks it and puts artwork at both sides. On a player's screenshot the scale was about 0.973. There the images of the bar's buttons scored 0.70 to 0.82, under the 0.925 they need, so nothing was found.

1. **A Frame stays 960x572** and means the same as before. Scripts, points, images and glyphs do not change.
2. **At 100 % display scaling nothing changes.** The window is 960x572 and its pixels are the Frame.
3. **On a scaled display the window is made larger**, for a scale of about 1.24 (1200x715 at 150 %).
4. **The place of the picture is measured, not assumed.** The height of the title bar is all that is unknown. It is the one at which game pixels explain the window best (`ViewportFinder`). No image is needed for it, so it works on any screen. It is measured once for each size.
5. **The game's own pixels are won back** (`PictureScaler`). The game scales bilinearly, so each window pixel is a known mix of two game pixels in each direction. Above scale 1 there are more window pixels than game pixels, and least squares gives the game's back.
6. **Points go the other way**: each click, drag and scroll is sent to the window pixel that shows that point of the Frame.
7. **A window that keeps another size is used as it is** from scale 1.1 up. Below that, or when the picture cannot be measured within 3 s, the op is an error, so nothing is clicked at a guess.

## Why

Measured on 9 screens of the live game, each at up to 9 sizes, with the 183 places where one of our images is seen at 960x572. The program is in `.scratch/scale-matching/bench`.

| Way                                                      | Found at 0.97 | Found at 1.5  | Found at 2.53 | Remarks                                       |
| -------------------------------------------------------- | ------------- | ------------- | ------------- | --------------------------------------------- |
| Images as they are (before)                              | 0 %           | 0 %           | 0 %           |                                               |
| The whole window stretched to 960x572                    | 0 %           | 2 %           | 0 %           | ignores title bar and sides                   |
| SIFT / ORB / AKAZE keypoints                             | 41 / 24 / 0 % | 43 / 17 / 0 % | 42 / 4 / 0 %  | our images are too small for keypoints        |
| pHash, told the right place                              | 92 %          | 94 %          | 94 %          | the rest is taken for another image           |
| Gradients                                                | 1 %           | 12 %          | 26 %          | at the threshold of 0.925                     |
| Picture's place, then plain resampling                   | 12 %          | 100 %         | 100 %         | text cannot be read: 20 to 50 % of pixels off |
| The image drawn at the window's scale, on the raw window | 100 %         | 100 %         | 100 %         | lowest right score 0.953, highest wrong 0.857 |

The last way is as good for images at any scale from 0.5 up, but only for images. Winning the Frame back serves every reader at once:

- From scale 1.25 up, 98.6 to 100 % of all pixels came back to within 1 of 255 levels; animations are part of the rest.
- Of the sightings of all 825 images on three screens, 98.6 % or more of each screen's were the same, and all were at 2.53. The others lie close to the threshold.
- Text is **not yet shown to read the same**. Sweeping 8 fonts over a whole screen, the number of characters stayed within 0.3 %, but fewer lines were identical: on Construction 302 of 341 at 1.25, 298 at 1.5, 330 at 2 and 315 at 2.53; on Storage 248 of 333 at 1.25. The other sizes of Storage, and other screens, were not finished. The sweep also reads rows where no text line starts, so this is no error rate for real reads; why the lines differ was not looked into.

## Considered Options

- **Numbers in place of the images** (the lowest DCT coefficients of each). Rejected. With half of the numbers kept, 8 to 19 % of the places fell under the threshold; with a quarter, over 90 %. Pixel art has nothing to leave out: all images together are about 650 KB, as much as their bare pixels.
- **Images from the game at full screen.** Not needed: the larger picture is the same 960x540, enlarged.
- **A neural embedding.** Not measured. It needs a model file and a runtime, and answers "alike", where the Scripts must tell AUTO on from AUTO off.
- **Making the window 960 wide with room for the taller title bar.** Its scale would be exactly 1 only if the title bar is a whole number of pixels, and the screenshot says about 46.5. Half a row off, neighbouring rows cannot be told apart.
- **A search over many scales.** Not needed, as the scale follows from the window.
- **Weighing a score by the state the game is in.** Not needed for this: right and wrong scores do not overlap. See `.scratch/scale-matching/issues/03-weigh-a-sighting-by-state.md`.

## Consequences

- On a scaled display a Frame costs about 70 ms instead of about 25, as more is captured and worked out. Timings of the Scripts were made for the faster one.
- The window is larger on such a PC. It may reach over the edge of a small screen, which does no harm to capture or posted input (`guess`: not tried).
- In a window whose width sets the scale, a title bar more than about a pixel from the expected height can be taken for its neighbour, one game pixel off. The size the helper sets is chosen so that this cannot happen.
- If the game ever stops scaling bilinearly, the misfit rises and the op fails with an error that names the size and the display scaling.
