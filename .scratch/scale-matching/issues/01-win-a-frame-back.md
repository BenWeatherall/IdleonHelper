# 01 Win a Frame back from a scaled window

State: built, on the branch `scale-independent-frames`.

- `backend/Vision/`: `Viewport` (where the picture lies), `ViewportFinder` (measures it), `PictureScaler` (wins the pixels back).
- `GameWindow.FitSize`, `WindowCapture` and `MouseSimulator` use it.
- Check: `IdleonHelperBackend.exe --check-vision`, run by `src/bun/game/vision.test.ts`.
