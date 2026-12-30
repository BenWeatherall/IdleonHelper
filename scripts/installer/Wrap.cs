// Single-file wrapper: unpacks Electrobun's Setup.exe and its .installer payload
// to a private temp folder, runs Setup, waits for it, then cleans up.
// "/extract <folder>" only unpacks. scripts/build-installer.ts fills in {{VERSION}}.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
[assembly: AssemblyTitle("IdleonHelper Setup")]
[assembly: AssemblyProduct("IdleonHelper")]
[assembly: AssemblyDescription("Unofficial build")]
[assembly: AssemblyVersion("{{VERSION}}.0")]
[assembly: AssemblyFileVersion("{{VERSION}}.0")]
[assembly: AssemblyInformationalVersion("{{VERSION}}")]
static class Wrap {
  static readonly string[] Files = {
    "IdleonHelper-Setup.exe",
    @".installer\IdleonHelper-Setup.metadata.json",
    @".installer\IdleonHelper-Setup.tar.zst" };
  static void Unpack(string dir) {
    Directory.CreateDirectory(Path.Combine(dir, ".installer"));
    for (int i = 0; i < Files.Length; i++)
      using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("f" + i))
      using (FileStream o = File.Create(Path.Combine(dir, Files[i]))) s.CopyTo(o);
  }
  static bool RunningFrom(string dir) {
    foreach (Process p in Process.GetProcessesByName("IdleonHelper-Setup"))
      try { if (p.MainModule.FileName.StartsWith(dir, StringComparison.OrdinalIgnoreCase)) return true; }
      catch { }
    return false;
  }
  [STAThread]
  static int Main(string[] a) {
    if (a.Length == 2 && a[0] == "/extract") { Unpack(a[1]); return 0; }
    string dir = Path.Combine(Path.GetTempPath(), "IdleonHelper-Setup-" + Guid.NewGuid().ToString("N"));
    int code = 1;
    try {
      Unpack(dir);
      ProcessStartInfo si = new ProcessStartInfo(Path.Combine(dir, Files[0]));
      si.UseShellExecute = false;
      // Not the temp folder: the app Setup starts would inherit it and lock it.
      si.WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
      using (Process p = Process.Start(si)) { p.WaitForExit(); code = p.ExitCode; }
      // Setup may hand over to a second copy of itself.
      Thread.Sleep(500);
      while (RunningFrom(dir)) Thread.Sleep(500);
    } catch (Exception e) {
      MessageBox.Show("Setup could not start:\n\n" + e.Message, "IdleonHelper Setup",
        MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
    for (int i = 0; i < 10 && Directory.Exists(dir); i++)
      try { Directory.Delete(dir, true); } catch { Thread.Sleep(500); }
    return code;
  }
}
