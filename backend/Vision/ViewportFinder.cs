using OpenCvSharp;

namespace IdleonHelperBackend.Vision;

/// <summary>
/// Measures where the game's picture lies in the window. The height of the
/// title bar is all that is not known: Windows' display scaling changes it, and
/// not to the pixel (about 46.5 was measured on a screenshot where 48 was
/// expected). It is the height at which game pixels explain the window best.
/// </summary>
public static class ViewportFinder
{
  private const int Columns = 48;
  /// <summary>How far the bar may be from its expected height. GameWindow.FitSize counts on it.</summary>
  public const double Around = 6;
  private const double Step = 0.0625;

  /// <summary>
  /// The smallest scale the app reads. Near 1 there is hardly a window pixel to
  /// spare, so neither the place nor the game's pixels are sure.
  /// </summary>
  public const double ReadableFrom = 1.1;

  /// <summary>The right place left 0.003 to 0.01 unexplained on the live game at scale 1.25 to 2.53.</summary>
  private const double GoodMisfit = 0.05;

  /// <summary>Misfits this close are no reason to prefer one height.</summary>
  private const double SameMisfit = 0.01;

  /// <summary>The viewport, and how much of the picture it leaves unexplained; null when it cannot be measured.</summary>
  public static (Viewport At, double Misfit)? Find(Mat client, Viewport expected)
  {
    if (expected.Scale < ReadableFrom) return null;
    using var columns = Sample(client, expected);
    // The bar may also have its usual height on a scaled display.
    foreach (var guess in new[] { expected.TitleBar, Viewport.FrameTitleBar }.Distinct())
    {
      if (Best(columns, expected, guess) is { Misfit: <= GoodMisfit } found) return found;
    }
    return null;
  }

  /// <summary>Whether the picture lies in the client area as `at` says.</summary>
  public static bool Fits(Mat client, Viewport at)
  {
    using var columns = Sample(client, at);
    return PictureScaler.Misfit(columns, at) <= GoodMisfit;
  }

  private static (Viewport At, double Misfit) Best(Mat columns, Viewport expected, double guess)
  {
    var steps = (int)Math.Round(Around / Step);
    var tried = Enumerable.Range(-steps, 2 * steps + 1)
      .AsParallel().AsOrdered()
      .Select(i => expected with { TitleBar = guess + i * Step })
      .Where(at => at.TitleBar >= 0)
      .Select(at => (At: at, Misfit: PictureScaler.Misfit(columns, at)))
      .ToList();
    var least = tried.Min(one => one.Misfit);
    // Each dip as deep as the deepest is a height that explains the window.
    return tried
      .Where((one, i) => one.Misfit <= least + SameMisfit &&
                         (i == 0 || one.Misfit <= tried[i - 1].Misfit) &&
                         (i == tried.Count - 1 || one.Misfit <= tried[i + 1].Misfit))
      .MinBy(one => (Math.Abs(one.At.TitleBar - guess), one.Misfit));
  }

  /// <summary>Single columns from all over the picture, as one narrow image.</summary>
  private static Mat Sample(Mat client, Viewport at)
  {
    var sample = new Mat(client.Height, Columns, client.Type());
    for (var i = 0; i < Columns; i++)
    {
      var x = Math.Clamp((int)(at.Left + (i + 0.5) / Columns * Viewport.PictureWidth * at.Scale), 0, client.Width - 1);
      using var from = client.Col(x);
      using var to = sample.Col(i);
      from.CopyTo(to);
    }
    var wide = new Mat();
    sample.ConvertTo(wide, MatType.CV_32F);
    sample.Dispose();
    return wide;
  }
}
