// Stands in for Electrobun's Setup.exe when scripts/build-installer.ts tries the
// wrapper: like the real one it hands over to a second copy of itself, but it
// installs nothing. The second copy looks for the payload only after the first
// has ended, so a wrapper that cleans up too early is caught.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading;
static class StandIn {
  static int Main(string[] a) {
    string me = Assembly.GetExecutingAssembly().Location;
    string log = Environment.GetEnvironmentVariable("STAND_IN_LOG");
    if (a.Length == 0) {
      File.AppendAllText(log, "dir " + Path.GetDirectoryName(me) + "\n");
      ProcessStartInfo si = new ProcessStartInfo(me, "second");
      si.UseShellExecute = false;
      Process.Start(si);
      return 7;
    }
    Thread.Sleep(2000);
    string payload = Path.Combine(Path.GetDirectoryName(me), @".installer\IdleonHelper-Setup.tar.zst");
    File.AppendAllText(log, "payload " + File.Exists(payload) + "\n");
    return 0;
  }
}
