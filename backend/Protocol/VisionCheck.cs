using IdleonHelperBackend.Utils;
using IdleonHelperBackend.Vision;
using OpenCvSharp;

namespace IdleonHelperBackend.Protocol;

/// <summary>
/// `--check-vision`: draws a made-up picture into windows of many sizes as the
/// game does, and checks that it is found there, that its own pixels come back,
/// and that a point goes to the pixel that shows it. Needs no Game window.
/// </summary>
internal static class VisionCheck
{
  /// <summary>Window size, title bar, and the display scaling that Windows would name for it.</summary>
  private static readonly (int Width, int Height, double Bar, int Dpi)[] Windows =
  [
    // The window's own size on a scaled display: 125, 150 and 200 %, and bars that are not as expected.
    (1200, 707, 40, 120), (1200, 715, 48, 144), (1200, 715, 46.5, 144), (1200, 715, 43, 144), (1200, 731, 64, 192),
    (1200, 715, 32, 144),
    // Sizes the window may keep.
    (1440, 842, 32, 96), (1920, 1040, 48, 144), (3440, 1400, 32, 96), (1200, 723, 46.5, 144), (1300, 1000, 48, 144),
  ];

  /// <summary>Of 255. The window holds whole levels, and winning pixels back makes that rounding larger. The readers ask for far more.</summary>
  private const double WorstAllowed = 8;

  public static int Run()
  {
    var failures = 0;
    using var picture = Picture();
    foreach (var (width, height, bar, dpi) in Windows)
    {
      var truth = new Viewport(width, height, bar);
      using var client = Draw(picture, truth);
      var found = ViewportFinder.Find(client, Viewport.Expected(width, height, dpi));
      var off = found is { } it ? Math.Abs(it.At.TitleBar - bar) : double.PositiveInfinity;
      var worst = found is { } at ? Worst(picture, client, at.At) : double.PositiveInfinity;
      failures += Report(off <= 0.07 && worst <= WorstAllowed, $"{width}x{height}, title bar {bar}",
        $"title bar off by {off:F3}, pixels by up to {worst}");
    }

    using (var flat = new Mat(723, 1200, MatType.CV_8UC3, new Scalar(40, 40, 40)))
      failures += Report(ViewportFinder.Find(flat, Viewport.Expected(1200, 723, 144)) == null,
        "a window with no picture is not measured", "it was");

    var frame = new Viewport(960, 572, 32);
    failures += Report(frame.IsFrame && frame.ToClient(714, 539) == (714, 539), "a Frame's points stay", "they moved");
    var scaled = new Viewport(1200, 723, 48);
    // The middle of a game pixel, 1.25 times as far from the picture's corner.
    failures += Report(scaled.ToClient(0, 32) == (0, 48) && scaled.ToClient(714, 539) == (893, 682),
      "a point goes to the pixel that shows it", $"{scaled.ToClient(0, 32)}, {scaled.ToClient(714, 539)}");
    failures += Exact(picture);
    failures += Report(GameWindow.FitSize(96) == (960, 572) && GameWindow.FitSize(144) == (1200, 715),
      "the window's size by display scaling", $"{GameWindow.FitSize(96)}, {GameWindow.FitSize(144)}");
    return failures == 0 ? 0 : 1;
  }

  private static int Report(bool isRight, string what, string wrong)
  {
    Console.WriteLine(isRight ? $"ok   {what}" : $"FAIL {what}: {wrong}");
    return isRight ? 0 : 1;
  }

  /// <summary>With a title bar of whole pixels there is a size that shows the picture as it is.</summary>
  private static int Exact(Mat picture)
  {
    var failures = 0;
    foreach (var bar in new[] { 40, 48, 64 })
    {
      var at = Viewport.Exact(bar)!.Value;
      using var client = Draw(picture, at);
      using var frame = PictureScaler.ToFrame(client, at);
      using var own = new Mat(frame, new Rect(0, Viewport.FrameTitleBar, picture.Width, picture.Height));
      var worst = Cv2.Norm(own, picture, NormTypes.INF);
      failures += Report(at.IsExact && worst == 0, $"{at.ClientWidth}x{at.ClientHeight}, title bar {bar}: exact", $"off by up to {worst}");

      using var large = Draw(picture, new Viewport(1200, 675 + bar - 8, bar));
      using var wonBack = PictureScaler.ToFrame(large, new Viewport(1200, 675 + bar - 8, bar));
      using var half = Draw(picture, at with { TitleBar = bar - 1 });
      using var halfOff = PictureScaler.ToFrame(half, at);
      failures += Report(PictureScaler.IsSamePlace(frame, wonBack) && !PictureScaler.IsSamePlace(halfOff, wonBack),
        $"title bar {bar}: half a pixel off is told from the right place", "it is not");
    }
    failures += Report(Viewport.Exact(46.5) is null, "a bar between two pixels has no exact size", "it has");
    return failures;
  }

  /// <summary>Flat blocks and single pixels, as in the game's own art.</summary>
  private static Mat Picture()
  {
    var random = new Random(1);
    using var blocks = new Mat(Viewport.PictureHeight / 6, Viewport.PictureWidth / 6, MatType.CV_8UC3);
    var picture = new Mat();
    Fill(blocks, () => (byte)random.Next(256));
    Cv2.Resize(blocks, picture, new Size(Viewport.PictureWidth, Viewport.PictureHeight), 0, 0, InterpolationFlags.Nearest);
    for (var i = 0; i < 20_000; i++)
      picture.Set(random.Next(picture.Height), random.Next(picture.Width),
        new Vec3b((byte)random.Next(256), (byte)random.Next(256), (byte)random.Next(256)));
    return picture;
  }

  private static void Fill(Mat mat, Func<byte> next)
  {
    for (var y = 0; y < mat.Height; y++)
    for (var x = 0; x < mat.Width; x++)
      mat.Set(y, x, new Vec3b(next(), next(), next()));
  }

  private static Mat Draw(Mat picture, Viewport at)
  {
    using var exact = new Mat();
    picture.ConvertTo(exact, MatType.CV_32F);
    using var drawn = new Mat();
    Bilinear(exact, drawn, at);
    var client = new Mat();
    drawn.ConvertTo(client, MatType.CV_8U);
    using var bar = new Mat(client, new Rect(0, 0, client.Width, (int)Math.Ceiling(at.TitleBar)));
    bar.SetTo(new Scalar(90, 80, 70));
    return client;
  }

  /// <summary>In steps of 1/256, as the live game's window showed.</summary>
  private static float Weight(double share) => (float)(Math.Round(share * 256) / 256);

  private static void Bilinear(Mat from, Mat to, Viewport at)
  {
    to.Create(at.ClientHeight, at.ClientWidth, MatType.CV_32FC3);
    Parallel.For(0, to.Height, y =>
    {
      var sy = Math.Clamp((y + 0.5 - at.Top) / at.Scale - 0.5, 0, from.Height - 1);
      var y0 = Math.Min((int)sy, from.Height - 2);
      var fy = Weight(sy - y0);
      for (var x = 0; x < to.Width; x++)
      {
        var sx = Math.Clamp((x + 0.5 - at.Left) / at.Scale - 0.5, 0, from.Width - 1);
        var x0 = Math.Min((int)sx, from.Width - 2);
        var fx = Weight(sx - x0);
        var mixed = new Vec3f();
        for (var c = 0; c < 3; c++)
          mixed[c] =
            (from.At<Vec3f>(y0, x0)[c] * (1 - fx) + from.At<Vec3f>(y0, x0 + 1)[c] * fx) * (1 - fy) +
            (from.At<Vec3f>(y0 + 1, x0)[c] * (1 - fx) + from.At<Vec3f>(y0 + 1, x0 + 1)[c] * fx) * fy;
        to.Set(y, x, mixed);
      }
    });
  }

  /// <summary>The largest error of any pixel, but for the two at each edge, which the window can share with what lies beside.</summary>
  private static double Worst(Mat picture, Mat client, Viewport at)
  {
    using var frame = PictureScaler.ToFrame(client, at);
    const int edge = 2;
    var inner = new Rect(edge, edge, picture.Width - 2 * edge, picture.Height - 2 * edge);
    using var back = new Mat(frame, new Rect(edge, Viewport.FrameTitleBar + edge, inner.Width, inner.Height));
    using var own = new Mat(picture, inner);
    return Cv2.Norm(back, own, NormTypes.INF);
  }
}
