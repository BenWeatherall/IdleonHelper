using System.Runtime.InteropServices;
using System.Runtime.Versioning;

namespace IdleonHelperBackend.Utils;

[SupportedOSPlatform("windows10.0.19041.0")]
public static class KeyboardSimulator
{
  public static async Task KeyPress(int virtualKeyCode, CancellationToken ct, int holdTime = 50)
  {
    ct.ThrowIfCancellationRequested();

    var hWnd = WindowCapture.GetWindowHandle(ct);

    // The game's page drops every key without the focus. This gives it that, and
    // leaves the window in front where it is (docs/game-input.md).
    PostMessage(hWnd, WmActivate, WaActive, IntPtr.Zero);
    PostMessage(hWnd, WmKeydown, (IntPtr)virtualKeyCode, IntPtr.Zero);
    try
    {
      await Task.Delay(holdTime, ct);
    }
    finally
    {
      // Released even when cancelled mid-hold.
      PostMessage(hWnd, WmKeyup, (IntPtr)virtualKeyCode, IntPtr.Zero);
    }
  }

  private const uint WmActivate = 0x0006;
  private static readonly IntPtr WaActive = 1;
  private const uint WmKeydown = 0x0100;
  private const uint WmKeyup = 0x0101;

  [DllImport("User32.dll")]
  private static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
}
