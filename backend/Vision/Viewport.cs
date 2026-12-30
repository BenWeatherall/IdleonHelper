namespace IdleonHelperBackend.Vision;

/// <summary>
/// Where the game's own 960x540 picture lies in the Game window's client area,
/// and how large. The game draws its title bar at the top, then the picture as
/// large as fits below it, 16:9 and centred; the bars beside it hold artwork,
/// not black. Everything the app knows is in Frame coordinates: the title bar's
/// usual 32 pixels, then the picture at its own size.
/// </summary>
public readonly record struct Viewport(int ClientWidth, int ClientHeight, double TitleBar)
{
  public const int PictureWidth = 960;
  public const int PictureHeight = 540;

  /// <summary>The title bar on a Frame, and in the window at 100 % display scaling.</summary>
  public const int FrameTitleBar = 32;
  public const int FrameHeight = FrameTitleBar + PictureHeight;

  /// <summary>Window pixels for one pixel of the game.</summary>
  public double Scale =>
    Math.Min(ClientWidth / (double)PictureWidth, (ClientHeight - TitleBar) / PictureHeight);

  public double Left => (ClientWidth - PictureWidth * Scale) / 2;
  public double Top => TitleBar + (ClientHeight - TitleBar - PictureHeight * Scale) / 2;

  /// <summary>The window's pixels are the Frame's: nothing is to be converted.</summary>
  public bool IsFrame => ClientWidth == PictureWidth && ClientHeight == FrameHeight && TitleBar == FrameTitleBar;

  /// <summary>The game's pixels stand in the window one for one: they are only to be cut out.</summary>
  public bool IsExact => Scale == 1 && Left == Math.Floor(Left) && Top == Math.Floor(Top);

  /// <summary>
  /// The window in which the picture is exact, below a title bar of this
  /// height; null when the bar is no whole number of pixels, as then the
  /// picture would lie between them.
  /// </summary>
  public static Viewport? Exact(double titleBar)
  {
    var whole = Math.Round(titleBar);
    return Math.Abs(titleBar - whole) > WholeWithin ? null : new(PictureWidth, PictureHeight + (int)whole, whole);
  }

  /// <summary>The bar is measured in steps of 1/16.</summary>
  private const double WholeWithin = 0.13;

  /// <summary>The first guess, before the picture itself is measured (ViewportFinder).</summary>
  public static Viewport Expected(int clientWidth, int clientHeight, int dpi) =>
    new(clientWidth, clientHeight, FrameTitleBar * dpi / 96.0);

  /// <summary>
  /// The window pixel that shows a point of the Frame. A point of the title
  /// bar keeps its share of the bar's height.
  /// </summary>
  public (int X, int Y) ToClient(int x, int y)
  {
    if (IsFrame) return (x, y);
    var clientX = Left + (x + 0.5) * Scale;
    var clientY = y < FrameTitleBar
      ? (y + 0.5) * TitleBar / FrameTitleBar
      : Top + (y - FrameTitleBar + 0.5) * Scale;
    return ((int)Math.Floor(clientX), (int)Math.Floor(clientY));
  }
}
