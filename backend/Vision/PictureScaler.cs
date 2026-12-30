using System.Numerics;
using System.Runtime.InteropServices;
using OpenCvSharp;

namespace IdleonHelperBackend.Vision;

/// <summary>
/// Undoes the game's scaling. The game draws its picture at 960x540 and puts it
/// into the window bilinearly, so every window pixel is a known mix of at most
/// two game pixels in each direction. From scale 1 up there are at least as
/// many window pixels as game pixels, and the game's pixels come back by least
/// squares: to within rounding, not as an approximation. Below 1 some
/// detail is gone for good, so the app does not read a window that small.
/// </summary>
public static class PictureScaler
{
  /// <summary>How strongly a pixel is held to its bilinear reading: only felt where the window does not tell.</summary>
  private const float Hold = 0.002f;

  /// <summary>A Frame, 960x572 BGR, of a client area at any size.</summary>
  public static Mat ToFrame(Mat client, Viewport at)
  {
    if (at.IsFrame) return client.Clone();
    var frame = new Mat(Viewport.FrameHeight, Viewport.PictureWidth, MatType.CV_8UC3);
    var barHeight = Math.Clamp((int)Math.Round(at.TitleBar), 1, client.Height);
    using (var bar = new Mat(client, new Rect(0, 0, client.Width, barHeight)))
    using (var to = new Mat(frame, new Rect(0, 0, frame.Width, Viewport.FrameTitleBar)))
      Cv2.Resize(bar, to, to.Size(), 0, 0, InterpolationFlags.Area);

    using var wide = new Mat();
    client.ConvertTo(wide, MatType.CV_32F);
    using var rows = Solve(wide, Viewport.PictureHeight, at.Scale, at.Top);
    using var turned = rows.T().ToMat();
    using var columns = Solve(turned, Viewport.PictureWidth, at.Scale, at.Left);
    using var picture = columns.T().ToMat();
    using var place = new Mat(frame, new Rect(0, Viewport.FrameTitleBar, Viewport.PictureWidth, Viewport.PictureHeight));
    picture.ConvertTo(place, MatType.CV_8U);
    return frame;
  }

  /// <summary>
  /// The `size` source rows behind the rows of `seen`. Each seen row mixes two
  /// neighbours, so the normal equations are tridiagonal; whole rows are
  /// eliminated at once.
  /// </summary>
  private static Mat Solve(Mat seen, int size, double scale, double start)
  {
    var width = seen.Width * seen.Channels();
    var diagonal = new float[size];
    var next = new float[size];
    var solved = new Mat(size, seen.Width, seen.Type(), Scalar.All(0));

    var first = Math.Max(0, (int)Math.Ceiling(start - 0.5));
    var last = Math.Min(seen.Height - 1, (int)Math.Ceiling(start + size * scale - 0.5) - 1);
    for (var row = first; row <= last; row++)
    {
      var (i, share) = Mix((row + 0.5 - start) / scale - 0.5, size);
      var values = Row(seen, row, width);
      diagonal[i] += (1 - share) * (1 - share);
      Add(Row(solved, i, width), values, 1 - share);
      if (share == 0) continue;
      diagonal[i + 1] += share * share;
      next[i] += share * (1 - share);
      Add(Row(solved, i + 1, width), values, share);
    }

    for (var i = 0; i < size; i++)
    {
      var (row, share) = Mix((i + 0.5) * scale + start - 0.5, seen.Height);
      diagonal[i] += Hold;
      Add(Row(solved, i, width), Row(seen, row, width), Hold * (1 - share));
      if (share > 0) Add(Row(solved, i, width), Row(seen, row + 1, width), Hold * share);
    }

    for (var i = 1; i < size; i++)
    {
      var factor = next[i - 1] / diagonal[i - 1];
      diagonal[i] -= factor * next[i - 1];
      Add(Row(solved, i, width), Row(solved, i - 1, width), -factor);
    }
    for (var i = size - 1; i >= 0; i--)
    {
      if (i < size - 1) Add(Row(solved, i, width), Row(solved, i + 1, width), -next[i]);
      Multiply(Row(solved, i, width), 1 / diagonal[i]);
    }
    return solved;
  }

  /// <summary>
  /// How badly game pixels explain what is seen in some columns of the window,
  /// 0 to 1 of its contrast. Only from scale 1 up does it say anything: then
  /// there are more window pixels than game pixels, and only the right place
  /// and scale fit them all.
  /// </summary>
  internal static double Misfit(Mat columns, Viewport at)
  {
    using var solved = Solve(columns, Viewport.PictureHeight, at.Scale, at.Top);
    var width = columns.Width * columns.Channels();
    var first = Math.Max(0, (int)Math.Ceiling(at.Top - 0.5) + 2);
    var last = Math.Min(columns.Height - 1, (int)Math.Floor(at.Top + Viewport.PictureHeight * at.Scale - 0.5) - 2);
    double wrong = 0, contrast = 0;
    for (var row = first; row <= last; row++)
    {
      var (i, share) = Mix((row + 0.5 - at.Top) / at.Scale - 0.5, Viewport.PictureHeight);
      var seen = Row(columns, row, width);
      var before = Row(columns, row - 1, width);
      var one = Row(solved, i, width);
      var two = Row(solved, share == 0 ? i : i + 1, width);
      for (var x = 0; x < width; x++)
      {
        var off = seen[x] - (one[x] * (1 - share) + two[x] * share);
        var step = seen[x] - before[x];
        wrong += off * off;
        contrast += step * step;
      }
    }
    return contrast == 0 ? 1 : Math.Sqrt(wrong / contrast);
  }

  /// <summary>The two neighbours a place lies between: the first, and the second's share. Held at the edges.</summary>
  private static (int First, float Share) Mix(double place, int size)
  {
    var held = Math.Clamp(place, 0, size - 1);
    var first = Math.Min((int)held, size - 1);
    var share = (float)(held - first);
    return share < 1e-4f ? (first, 0) : (first, share);
  }

  private static unsafe Span<float> Row(Mat mat, int row, int width) => new((void*)mat.Ptr(row), width);

  private static void Add(Span<float> to, ReadOnlySpan<float> from, float times)
  {
    var wide = MemoryMarshal.Cast<float, Vector<float>>(to);
    var add = MemoryMarshal.Cast<float, Vector<float>>(from);
    var by = new Vector<float>(times);
    for (var i = 0; i < wide.Length; i++) wide[i] += add[i] * by;
    for (var i = wide.Length * Vector<float>.Count; i < to.Length; i++) to[i] += from[i] * times;
  }

  private static void Multiply(Span<float> values, float times)
  {
    var wide = MemoryMarshal.Cast<float, Vector<float>>(values);
    for (var i = 0; i < wide.Length; i++) wide[i] *= times;
    for (var i = wide.Length * Vector<float>.Count; i < values.Length; i++) values[i] *= times;
  }
}
