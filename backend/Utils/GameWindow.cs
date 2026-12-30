using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using IdleonHelperBackend.Vision;

namespace IdleonHelperBackend.Utils;

/// <summary>
/// The program the backend works on: its window's title, its exe, and what
/// Steam is asked in order to start it. One value, handed to the code that
/// looks for the window; the checks hand in their stand-in's.
/// </summary>
internal sealed record GameProgram(string WindowTitle, string Executable, IReadOnlyList<string> SteamArguments)
{
  /// <summary>The real game. Only a backend with the live switch may use it.</summary>
  public static readonly GameProgram Idleon =
    new("Legends Of Idleon", "LegendsOfIdleon.exe", ["-applaunch", IdleonAppId]);

  /// <summary>The game's number at Steam.</summary>
  public const string IdleonAppId = "1476970";
}

/// <summary>One start of a program: a process id alone is given out again later.</summary>
internal sealed record GameProcess(int Id, DateTimeOffset StartedAt)
{
  /// <summary>The same start to the millisecond, which is as fine as the wire tells it.</summary>
  public bool IsSameStart(GameProcess other) =>
    Id == other.Id && StartedAt.ToUnixTimeMilliseconds() == other.StartedAt.ToUnixTimeMilliseconds();

  public static GameProcess Of(int id)
  {
    try
    {
      using var process = Process.GetProcessById(id);
      return new GameProcess(id, process.StartTime);
    }
    catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
    {
      throw new GameWindowNotFoundException($"The Game window's process {id} is gone");
    }
  }
}

/// <summary>
/// The one window of a GameProgram: the title must be its title and the exe of
/// the process that owns it must be its exe, since any program can show the
/// same title. Nothing here sends input.
/// </summary>
internal sealed class GameWindow(GameProgram program)
{
  /// <summary>How much larger Resize makes the window: the size that brought a black window's picture (#458).</summary>
  private const int ResizeWidth = 40;
  private const int ResizeHeight = 48;

  /// <summary>The size every Frame, image and point is made for, at 100 % display scaling.</summary>
  public const int FitWidth = Viewport.PictureWidth;
  public const int FitHeight = Viewport.FrameHeight;

  /// <summary>
  /// On a scaled display the title bar is taller and leaves the picture less
  /// than its own size in 960x572. There the window is made for this scale:
  /// enough to win back the game's own pixels (ADR 0081).
  /// </summary>
  private const double ScaledFit = 1.25;

  /// <summary>
  /// Rows left out of that, so that the window's height sets the scale for any
  /// title bar ViewportFinder looks for: only then can it tell each from the next.
  /// </summary>
  private const int ScaledFitLess = (int)ViewportFinder.Around + 2;
  private const int UnscaledDpi = 96;

  /// <summary>How long the window may take to leave the maximized state. A guess: the game can stall.</summary>
  private static readonly TimeSpan RestoreLimit = TimeSpan.FromSeconds(5);
  private const int RestorePollMs = 20;

  /// <summary>
  /// After a change of size, the time for the game to lay out its picture
  /// anew, and for a window that takes its old size back to do so. A guess.
  /// </summary>
  private const int SettleMs = 300;

  private IntPtr _cached = IntPtr.Zero;

  public IntPtr Handle()
  {
    var cached = _cached;
    if (cached != IntPtr.Zero && IsOurs(cached)) return cached;

    var hwnd = IntPtr.Zero;
    while ((hwnd = FindWindowEx(IntPtr.Zero, hwnd, null, program.WindowTitle)) != IntPtr.Zero)
    {
      if (IsOurs(hwnd)) return _cached = hwnd;
    }
    throw new GameWindowNotFoundException($"Window '{program.WindowTitle}' not found");
  }

  public static int ProcessId(IntPtr hwnd)
  {
    GetWindowThreadProcessId(hwnd, out var id);
    return (int)id;
  }

  /// <summary>
  /// The window at the size for its display (FitSize). A maximized one is
  /// restored first, without activating it: it takes no other size. A window
  /// that keeps another size will do when it is large enough to be read; where
  /// the picture lies in it is measured (WindowCapture). Else this throws, so
  /// nothing is seen or clicked at the wrong place.
  /// </summary>
  public IntPtr Fitted(CancellationToken ct)
  {
    ct.ThrowIfCancellationRequested();
    var hwnd = Handle();
    if (IsIconic(hwnd))
      throw new InvalidOperationException("The Game window is minimized. Restore it and try again");
    if (IsFit(hwnd)) return hwnd;

    if (IsZoomed(hwnd))
    {
      // Asked, not made to: a game that hangs would hold this call up with it.
      ShowWindowAsync(hwnd, SwShowNoActivate);
      var waited = Stopwatch.StartNew();
      while (IsZoomed(hwnd) && waited.Elapsed < RestoreLimit) Pause(RestorePollMs, ct);
    }
    if (!IsZoomed(hwnd))
    {
      var (left, top, _, _) = Bounds(hwnd);
      var (width, height) = FitSize(Dpi(hwnd));
      Move(hwnd, left, top, width, height);
      Pause(SettleMs, ct);
    }

    if (IsFit(hwnd)) return hwnd;
    var now = Bounds(hwnd);
    if (Viewport.Expected(now.Width, now.Height, Dpi(hwnd)).Scale >= ViewportFinder.ReadableFrom) return hwnd;
    var (needed, high) = FitSize(Dpi(hwnd));
    throw new InvalidOperationException(
      $"The Game window stays {(IsZoomed(hwnd) ? "maximized" : "at another size")} ({now.Width}x{now.Height}), "
      + $"and the helper needs {needed}x{high} or more. Take the game out of maximized or full-screen mode and try again");
  }

  private static bool IsFit(IntPtr hwnd) =>
    !IsZoomed(hwnd) && Bounds(hwnd) is var now && (now.Width, now.Height) == FitSize(Dpi(hwnd));

  /// <summary>The size of the window that shows the picture best: its own size, or ScaledFit on a scaled display.</summary>
  internal static (int Width, int Height) FitSize(int dpi) => dpi == UnscaledDpi
    ? (FitWidth, FitHeight)
    : ((int)(Viewport.PictureWidth * ScaledFit),
      (int)(Viewport.PictureHeight * ScaledFit) + (int)Math.Ceiling(Viewport.FrameTitleBar * dpi / (double)UnscaledDpi) - ScaledFitLess);

  public static int Dpi(IntPtr hwnd) => GetDpiForWindow(hwnd) is > 0 and var dpi ? (int)dpi : UnscaledDpi;

  private static void Pause(int ms, CancellationToken ct)
  {
    if (ct.WaitHandle.WaitOne(ms)) ct.ThrowIfCancellationRequested();
  }

  /// <summary>
  /// Makes the window a little larger for `hold`, then puts it back to its
  /// size, also when cancelled in between. It is the last try to wake a Frozen
  /// game, and brings the picture of a new window that paints only black.
  /// </summary>
  public async Task Resize(TimeSpan hold, CancellationToken ct)
  {
    ct.ThrowIfCancellationRequested();
    var hwnd = Handle();
    if (IsIconic(hwnd)) throw new InvalidOperationException("The Game window is minimized; it is not resized");
    var before = Bounds(hwnd);
    try
    {
      Move(hwnd, before.Left, before.Top, before.Width + ResizeWidth, before.Height + ResizeHeight);
      await Task.Delay(hold, ct);
    }
    finally
    {
      Move(hwnd, before.Left, before.Top, before.Width, before.Height);
    }
    var after = Bounds(hwnd);
    if ((after.Width, after.Height) != (before.Width, before.Height))
      throw new InvalidOperationException(
        $"The Game window stayed at {after.Width}x{after.Height}, not {before.Width}x{before.Height}");
  }

  /// <summary>Asks the window to close, as its X does. It may not listen; the caller watches the process.</summary>
  public static void AskToClose(IntPtr hwnd) => PostMessage(hwnd, WmClose, IntPtr.Zero, IntPtr.Zero);

  private bool IsOurs(IntPtr hwnd) => ProgramProcesses.Runs(ProcessId(hwnd), program.Executable);

  private static (int Left, int Top, int Width, int Height) Bounds(IntPtr hwnd) =>
    GetWindowRect(hwnd, out var r)
      ? (r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top)
      : throw new Win32Exception();

  private static void Move(IntPtr hwnd, int x, int y, int width, int height)
  {
    if (!MoveWindow(hwnd, x, y, width, height, true)) throw new Win32Exception();
  }

  #region P/Invoke

  private const uint WmClose = 0x0010;
  private const int SwShowNoActivate = 4;

  [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string? className, string title);

  [DllImport("user32.dll")]
  private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);

  [DllImport("user32.dll")]
  private static extern uint GetDpiForWindow(IntPtr hwnd);

  [DllImport("user32.dll")]
  private static extern bool IsIconic(IntPtr hwnd);

  [DllImport("user32.dll")]
  private static extern bool IsZoomed(IntPtr hwnd);

  [DllImport("user32.dll")]
  private static extern bool ShowWindowAsync(IntPtr hwnd, int command);

  [DllImport("user32.dll", SetLastError = true)]
  private static extern bool GetWindowRect(IntPtr hwnd, out Rect rect);

  [DllImport("user32.dll", SetLastError = true)]
  private static extern bool MoveWindow(IntPtr hwnd, int x, int y, int width, int height, bool repaint);

  [DllImport("user32.dll", SetLastError = true)]
  private static extern bool PostMessage(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam);

  [StructLayout(LayoutKind.Sequential)]
  private struct Rect
  {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
  }

  #endregion
}
