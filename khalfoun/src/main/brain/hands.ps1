# Khalfoun's hands on the whole computer (Windows): the mouse and the keyboard, as a person
# uses them. One long-lived process: each request is one line of base64 JSON on stdin, each
# answer one line of base64 JSON on stdout. Only the fixed operations below exist; numbers
# and key names are checked, nothing from a request is ever run as code.
# Coordinates are physical screen pixels (the process is DPI aware).

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8

Add-Type -Name H -Namespace K -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
[DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, int data, UIntPtr extra);
[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint f, UIntPtr extra);
[DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
public struct POINT { public int X; public int Y; }
'@
[void][K.H]::SetProcessDPIAware()

# ---- Windows of the desktop: the list the teacher sees on the taskbar, and what can be done
# to one of them (identified by its handle from that list).
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Collections.Generic;
public static class KWin {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern IntPtr GetKeyboardLayout(uint t);
  [StructLayout(LayoutKind.Sequential)] struct GUITHREADINFO { public int cbSize; public int flags; public IntPtr hwndActive, hwndFocus, hwndCapture, hwndMenuOwner, hwndMoveSize, hwndCaret; public RECT rcCaret; }
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint t, ref GUITHREADINFO i);
  [DllImport("user32.dll")] static extern int GetKeyboardLayoutList(int n, IntPtr[] list);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr LoadKeyboardLayout(string id, uint flags);
  /* 5.18: the keyboard's language in the window in front: one he has, or the standard one of that language */
  public static bool Language(bool arabic) {
    int want = arabic ? 0x01 : 0x09;
    IntPtr[] all = new IntPtr[32]; int n = GetKeyboardLayoutList(all.Length, all);
    IntPtr h = IntPtr.Zero;
    for (int i = 0; i < n; i++) if ((all[i].ToInt64() & 0x3FF) == want) { h = all[i]; break; }
    if (h == IntPtr.Zero) h = LoadKeyboardLayout(arabic ? "00000401" : "00000409", 0);
    if (h == IntPtr.Zero) return false;
    IntPtr w = GetForegroundWindow(); uint pid; uint tid = GetWindowThreadProcessId(w, out pid);
    GUITHREADINFO g = new GUITHREADINFO(); g.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
    IntPtr at = GetGUIThreadInfo(tid, ref g) && g.hwndFocus != IntPtr.Zero ? g.hwndFocus : w;
    /* asked, looked at, and if the program did not take it, asked for the next one until it is there */
    for (int i = 0; i < 8; i++) {
      PostMessage(at, 0x0050, (IntPtr)(i < 2 ? 0 : 2), h);
      for (int k = 0; k < 6; k++) { System.Threading.Thread.Sleep(25); if ((GetKeyboardLayout(tid).ToInt64() & 0x3FF) == want) return true; }
    }
    return false;
  }
  public static List<string> List() {
    var o = new List<string>();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero) return true; // owned windows are dialogs of others
      if ((GetWindowLong(h, -20) & 0x80) != 0) return true; // tool windows
      int cloaked; if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
      var sb = new StringBuilder(512); GetWindowText(h, sb, 512);
      string t = sb.ToString(); if (t.Length == 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      RECT r; GetWindowRect(h, out r);
      o.Add(((long)h).ToString() + "	" + pid + "	" + (IsIconic(h) ? "min" : IsZoomed(h) ? "max" : "normal") + "	" + r.L + "," + r.T + "," + (r.R - r.L) + "," + (r.B - r.T) + "	" + t.Replace("	", " "));
      return true;
    }, IntPtr.Zero);
    return o;
  }
  // 5.13 the pilot: the window in front, in one quick call: hwnd, process id, program, class, place, title
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  // (a program's number is given to another one after it closes: a name is kept 2 seconds, never longer)
  static Dictionary<uint, string> names = new Dictionary<uint, string>(); static long namesAt = 0;
  public static string NameOf(uint pid) {
    string n; long at = DateTime.UtcNow.Ticks / 10000;
    if (at - namesAt > 2000) { names.Clear(); namesAt = at; }
    if (names.TryGetValue(pid, out n)) return n;
    try { n = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { n = "?"; }
    names[pid] = n;
    return n;
  }
  public static string Front() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return "";
    uint pid; GetWindowThreadProcessId(h, out pid);
    var t = new StringBuilder(512); GetWindowText(h, t, 512);
    var c = new StringBuilder(200); GetClassName(h, c, 200);
    RECT r; GetWindowRect(h, out r);
    return ((long)h).ToString() + "	" + pid + "	" + NameOf(pid) + "	" + c.ToString().Replace("	", " ") + "	" + r.L + "," + r.T + "," + (r.R - r.L) + "," + (r.B - r.T) + "	" + t.ToString().Replace("	", " ");
  }
  // half of the screen the window is on («حط الوورد يمين»), like Win+arrow but for any window
  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO i);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint f);
  [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")] static extern int FrameOf(IntPtr h, int a, out RECT r, int s);
  public static bool Half(IntPtr w, bool right) {
    if (IsZoomed(w) || IsIconic(w)) ShowWindow(w, 9);
    var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
    if (!GetMonitorInfo(MonitorFromWindow(w, 2), ref mi)) return false;
    int half = (mi.rcWork.R - mi.rcWork.L) / 2; int x = right ? mi.rcWork.L + half : mi.rcWork.L;
    int y = mi.rcWork.T; int hh = mi.rcWork.B - mi.rcWork.T;
    // Windows counts an invisible border around a window: the part he sees fills the half
    RECT o, f; int l = 0, t = 0, r = 0, b = 0;
    if (GetWindowRect(w, out o) && FrameOf(w, 9, out f, 16) == 0) { l = f.L - o.L; t = f.T - o.T; r = o.R - f.R; b = o.B - f.B; }
    return SetWindowPos(w, IntPtr.Zero, x - l, y - t, half + l + r, hh + t + b, 0x0014);
  }
  // Esc twice within a second stops Khalfoun's work. Only this one key is looked at, only while he
  // works (Arm), and nothing is hooked: no keyboard hook for an antivirus to worry about.
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  static long armedUntil = 0; static long ownUntil = 0; static int stops = 0; static Thread watcher = null;
  static readonly object gate = new object();
  static long Now() { return DateTime.UtcNow.Ticks / 10000; }
  public static void OwnEsc() { Interlocked.Exchange(ref ownUntil, Now() + 400); }
  public static int EscStops { get { return stops; } }
  public static int Arm(int ms) {
    lock (gate) {
      Interlocked.Exchange(ref armedUntil, Now() + ms);
      if (watcher == null || !watcher.IsAlive) { watcher = new Thread(Watch); watcher.IsBackground = true; watcher.Start(); }
    }
    return stops;
  }
  static void Watch() {
    bool was = false; long first = 0;
    while (true) {
      long n = Now();
      lock (gate) { if (n > Interlocked.Read(ref armedUntil)) { watcher = null; return; } }
      bool down = (GetAsyncKeyState(0x1B) & 0x8000) != 0;
      if (down && !was && n > Interlocked.Read(ref ownUntil)) {
        if (n - first < 1000) { Interlocked.Increment(ref stops); first = 0; } else first = n;
      }
      was = down;
      Thread.Sleep(20);
    }
  }
  public static bool Focus(IntPtr w) {
    if (IsIconic(w)) ShowWindow(w, 9);
    uint x; uint fgt = GetWindowThreadProcessId(GetForegroundWindow(), out x); uint me = GetCurrentThreadId();
    bool att = fgt != 0 && fgt != me && AttachThreadInput(me, fgt, true);
    BringWindowToTop(w); SetForegroundWindow(w);
    if (att) AttachThreadInput(me, fgt, false);
    if (GetForegroundWindow() == w) return true;
    Thread.Sleep(60);
    if (GetForegroundWindow() == w) return true;
    // 5.13: second try as in foreground-script.js: a key that means nothing to any program counts as
    // input. Never Alt: an Alt tap leaves Notepad in its menu and the next keys are lost.
    keybd_event(0xE8, 0, 0, UIntPtr.Zero); keybd_event(0xE8, 0, 2, UIntPtr.Zero);
    SetForegroundWindow(w);
    return GetForegroundWindow() == w;
  }
  [DllImport("user32.dll")] static extern void keybd_event(byte v, byte s, uint f, UIntPtr e);
}
"@
# ---- Windows UI Automation: the buttons, boxes, menus and links of a window, read the way a
# screen reader reads them (faster and more exact than a screenshot), and pressing / filling one
# of them by its number in the last list. Names come from the programs: they are data only.
# 5.4: password boxes are never touched («secure»), a button in a dialog carries the dialog's text
# (so «موافق» under «حذف الملف؟» is known), and an element that changed since the list is refused
# («stale»). These three ideas come from Freefall (github.com/walidboulanouar/freefall, MIT License,
# Copyright (c) 2026 Freefall contributors), written again here.
Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;
public static class KUia {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  static List<AutomationElement> cache = new List<AutomationElement>();
  static List<string> cacheSig = new List<string>();
  static List<System.Windows.Rect> cacheRect = new List<System.Windows.Rect>();
  static List<string> cacheInfo = new List<string>();
  static IntPtr cacheWin = IntPtr.Zero;
  static readonly HashSet<ControlType> Wanted = new HashSet<ControlType> {
    ControlType.Button, ControlType.Edit, ControlType.CheckBox, ControlType.RadioButton, ControlType.ComboBox,
    ControlType.ListItem, ControlType.MenuItem, ControlType.TabItem, ControlType.Hyperlink, ControlType.TreeItem,
    ControlType.SplitButton, ControlType.Slider, ControlType.DataItem, ControlType.Spinner, ControlType.Document, ControlType.MenuBar
  };
  static string Clean(string s, int max) {
    if (s == null) return "";
    s = s.Replace("\t", " ").Replace("\r", " ").Replace("\n", " ").Trim();
    return s.Length > max ? s.Substring(0, max) : s;
  }
  static string Sig(AutomationElement.AutomationElementInformation c) {
    return c.ControlType.ProgrammaticName + "|" + Clean(c.Name, 80);
  }
  // the text of the dialog an element sits in («هل تريد حذف الملف؟»), or "" when it is not in one
  static string DialogOf(AutomationElement el, Dictionary<string, string> memo) {
    try {
      var walker = TreeWalker.ControlViewWalker;
      var p = walker.GetParent(el);
      int up = 0;
      while (p != null && up < 12) {
        var c = p.Current;
        if (c.ControlType == ControlType.Window) {
          string key = string.Join(".", Array.ConvertAll(p.GetRuntimeId(), v => v.ToString()));
          string got;
          if (memo != null && memo.TryGetValue(key, out got)) return got;
          object wp;
          bool modal = c.ClassName == "#32770" || (p.TryGetCurrentPattern(WindowPattern.Pattern, out wp) && ((WindowPattern)wp).Current.IsModal);
          string t = modal ? DialogText(p, c.Name) : "";
          if (memo != null) memo[key] = t;
          return t;
        }
        p = walker.GetParent(p);
        up++;
      }
    } catch { }
    return "";
  }
  static string DialogText(AutomationElement win, string title) {
    var parts = new List<string>();
    string head = Clean(title, 80);
    if (head.Length > 0) parts.Add(head);
    try {
      var texts = win.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Text));
      int n = 0;
      foreach (AutomationElement t in texts) {
        if (n >= 6) break;
        string s = Clean(t.Current.Name, 160);
        if (s.Length > 0) { parts.Add(s); n++; }
      }
    } catch { }
    return Clean(string.Join(" | ", parts), 240);
  }
  static string FlagsOf(AutomationElement el, AutomationElement.AutomationElementInformation c) {
    string flags = c.IsEnabled ? "" : "d";
    if (c.IsPassword) return (flags + " p").Trim(); // never read, never filled
    object pat;
    if (el.TryGetCurrentPattern(ValuePattern.Pattern, out pat)) { if (!((ValuePattern)pat).Current.IsReadOnly) flags += "v"; }
    else if (TextArea(c)) flags += "v"; // a rich text area (Windows 11 Notepad, WordPad): filled by focus + paste
    if (el.TryGetCurrentPattern(TogglePattern.Pattern, out pat)) flags += ((TogglePattern)pat).Current.ToggleState == ToggleState.On ? " on" : " off";
    return flags.Trim();
  }
  static bool Pressable(ControlType t) {
    return t == ControlType.Button || t == ControlType.SplitButton || t == ControlType.MenuItem || t == ControlType.ListItem || t == ControlType.Hyperlink;
  }
  // index, type, name, x,y,w,h (physical pixels), flags (d = disabled, v = can be filled, on/off = a check box,
  // p = a password box), and for a button in a dialog the dialog's text
  // 5.11: each list has a number; a press that names an older list's number is refused (stale),
  // so two readers (look_screen's glance, a voice press, ui_elements) never press each other's items
  static int gen = 0;
  public static int Gen { get { return gen; } }
  public static List<string> List(IntPtr win, int max, int budgetMs) {
    var o = new List<string>();
    cache.Clear(); cacheSig.Clear(); cacheRect.Clear(); cacheInfo.Clear();
    gen++;
    var memo = new Dictionary<string, string>();
    if (win == IntPtr.Zero) win = GetForegroundWindow();
    if (win == IntPtr.Zero || !IsWindow(win)) throw new Exception("no_window");
    cacheWin = win;
    var root = AutomationElement.FromHandle(win);
    var walker = TreeWalker.ControlViewWalker;
    var queue = new Queue<AutomationElement>();
    queue.Enqueue(root);
    var clock = Stopwatch.StartNew();
    int seen = 0;
    while (queue.Count > 0 && cache.Count < max && clock.ElapsedMilliseconds < budgetMs && seen < 4000) {
      var el = queue.Dequeue();
      AutomationElement child = null;
      try { child = walker.GetFirstChild(el); } catch { }
      while (child != null) {
        seen++;
        queue.Enqueue(child);
        try {
          var c = child.Current;
          if (Wanted.Contains(c.ControlType) && !c.IsOffscreen) {
            var r = c.BoundingRectangle;
            if (!r.IsEmpty && r.Width >= 2 && r.Height >= 2) {
              string name = Clean(c.Name, 80);
              if (name.Length == 0) name = Clean(c.HelpText, 80);
              string flags = FlagsOf(child, c);
              if (name.Length > 0 || flags.Contains("v") || flags.Contains("p")) {
                string dialog = Pressable(c.ControlType) ? DialogOf(child, memo) : "";
                string type = c.ControlType.ProgrammaticName.Replace("ControlType.", "");
                string info = type + "\t" + name + "\t" + (int)r.X + "," + (int)r.Y + "," + (int)r.Width + "," + (int)r.Height + "\t" + flags + "\t" + dialog;
                o.Add(cache.Count + "\t" + info);
                cache.Add(child); cacheSig.Add(Sig(c)); cacheRect.Add(r); cacheInfo.Add(info);
              }
            }
          }
        } catch { }
        if (cache.Count >= max) break;
        try { child = walker.GetNextSibling(child); } catch { child = null; }
      }
    }
    return o;
  }
  // 5.13 the pilot: the same list, asked for in ONE request (Windows sends every name, place and state
  // back together) instead of a question per button. The walk above stays for windows that refuse it.
  static CacheRequest quickAsk = null; static Condition quickWant = null;
  static void QuickSetup() {
    if (quickAsk != null) return;
    var types = new List<Condition>();
    foreach (var t in Wanted) types.Add(new PropertyCondition(AutomationElement.ControlTypeProperty, t));
    types.Add(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Window));
    quickWant = new AndCondition(new OrCondition(types.ToArray()), new PropertyCondition(AutomationElement.IsOffscreenProperty, false));
    var c = new CacheRequest();
    c.Add(AutomationElement.NameProperty); c.Add(AutomationElement.ControlTypeProperty); c.Add(AutomationElement.HelpTextProperty);
    c.Add(AutomationElement.BoundingRectangleProperty); c.Add(AutomationElement.IsEnabledProperty); c.Add(AutomationElement.IsPasswordProperty);
    c.Add(AutomationElement.IsKeyboardFocusableProperty);
    c.Add(ValuePattern.Pattern); c.Add(ValuePattern.IsReadOnlyProperty); c.Add(TogglePattern.Pattern); c.Add(TogglePattern.ToggleStateProperty);
    quickAsk = c;
  }
  /** One reading of a window: its items, and what the window was like when the reading began. */
  public class Seen {
    public IntPtr Win; public string Title = ""; public RC Place; public long Mark; public long At; public long Took; public bool Found;
    public List<AutomationElement> Els = new List<AutomationElement>(); public List<string> Sigs = new List<string>();
    public List<System.Windows.Rect> Rects = new List<System.Windows.Rect>(); public List<string> Infos = new List<string>();
  }
  static readonly object setup = new object();
  static void ReadNow(Seen s, int max) {
    lock (setup) QuickSetup();
    AutomationElementCollection found;
    using (quickAsk.Activate()) { found = AutomationElement.FromHandle(s.Win).FindAll(TreeScope.Descendants, quickWant); }
    s.Found = true;
    // is there a question open (a dialog)? only then is each button's own dialog looked up
    var memo = new Dictionary<string, string>();
    string whole = ""; var asks = new List<System.Windows.Rect>();
    try {
      var root = AutomationElement.FromHandle(s.Win); object wp; var rc = root.Current;
      if (rc.ClassName == "#32770" || (root.TryGetCurrentPattern(WindowPattern.Pattern, out wp) && ((WindowPattern)wp).Current.IsModal)) whole = DialogText(root, rc.Name);
    } catch { }
    // (5.15: the windows inside come with the same request, not with a second walk through everything)
    foreach (AutomationElement w in found) { try { if (w.Cached.ControlType == ControlType.Window) asks.Add(w.Cached.BoundingRectangle); } catch { } }
    foreach (AutomationElement el in found) {
      if (s.Els.Count >= max) break;
      try {
        var c = el.Cached; var r = c.BoundingRectangle;
        if (c.ControlType == ControlType.Window) continue;
        if (r.IsEmpty || r.Width < 2 || r.Height < 2) continue;
        string name = Clean(c.Name, 80); if (name.Length == 0) name = Clean(c.HelpText, 80);
        string flags = c.IsEnabled ? "" : "d"; object pat;
        if (c.IsPassword) flags = (flags + " p").Trim();
        else {
          if (el.TryGetCachedPattern(ValuePattern.Pattern, out pat)) { if (!((ValuePattern)pat).Cached.IsReadOnly) flags += "v"; }
          else if (c.IsEnabled && c.IsKeyboardFocusable && (c.ControlType == ControlType.Document || c.ControlType == ControlType.Edit)) flags += "v";
          if (el.TryGetCachedPattern(TogglePattern.Pattern, out pat)) flags += ((TogglePattern)pat).Cached.ToggleState == ToggleState.On ? " on" : " off";
          flags = flags.Trim();
        }
        if (name.Length == 0 && !flags.Contains("v") && !flags.Contains("p")) continue;
        string dialog = "";
        if (Pressable(c.ControlType)) {
          dialog = whole;
          if (dialog.Length == 0) foreach (var a in asks) if (a.Contains(r)) { dialog = DialogOf(el, memo); break; }
        }
        string type = c.ControlType.ProgrammaticName.Replace("ControlType.", "");
        s.Infos.Add(type + "\t" + name + "\t" + (int)r.X + "," + (int)r.Y + "," + (int)r.Width + "," + (int)r.Height + "\t" + flags + "\t" + dialog);
        s.Els.Add(el); s.Sigs.Add(Sig(c)); s.Rects.Add(r);
      } catch { }
    }
  }
  /** This reading becomes the list that a press is about (its number goes up, as with every new list). */
  static List<string> Publish(Seen s) {
    cache = new List<AutomationElement>(s.Els); cacheSig = new List<string>(s.Sigs); cacheRect = new List<System.Windows.Rect>(s.Rects); cacheInfo = new List<string>(s.Infos);
    gen++; cacheWin = s.Win;
    var o = new List<string>();
    for (int i = 0; i < s.Infos.Count; i++) o.Add(i + "\t" + s.Infos[i]);
    return o;
  }
  public static List<string> Quick(IntPtr win, int max, int budgetMs, bool fresh) {
    if (win == IntPtr.Zero) win = GetForegroundWindow();
    if (win == IntPtr.Zero || !IsWindow(win)) throw new Exception("no_window");
    long t0 = Now();
    if (!fresh) { var e = Ready(win, budgetMs); if (e != null) { Interlocked.Increment(ref reused); return Publish(e); } }
    budgetMs = Math.Max(budgetMs / 2, (int)(budgetMs - (Now() - t0)));
    var s = new Seen(); s.Win = win;
    Interlocked.Increment(ref holding);
    try {
      var job = System.Threading.Tasks.Task.Run(() => ReadNow(s, max));
      bool came = false;
      try { came = job.Wait(budgetMs); if (!came && s.Found) came = job.Wait(600); } catch { }
      if (!came || job.IsFaulted) return null; // too slow, or refused: the caller walks instead
    } finally { Interlocked.Decrement(ref holding); }
    return Publish(s);
  }

  // ---- 5.15 «عين حية»: the buttons of the window in front are read BEFORE he gives an order.
  // Two quiet threads, only in this process, and only while Main turned them on (Eye):
  //   Pump   sees what may have changed the window: another window in front, its title or place, his clicks and
  //          keys (that there was one, never which), and Windows' own notices of parts that came or went. Each
  //          of them raises `marks`. No hook on the keyboard or the mouse.
  //   Reader reads the window again once it is calm, and keeps that one reading here (`seen`).
  // A kept reading is handed out only while nothing raised `marks` since it began, for 1.5 seconds at most, and a
  // press still looks at the button itself first (Do): so nothing is ever pressed from an old list.
  // Not read at all: Khalfoun's own window, chats, mail, calls and cameras (Main says which: core/privacy.js),
  // a slide show, a window that hangs. Kept in memory only, one window at a time; nothing is written or sent.
  // Its cost has a ceiling: 50 ms of reading for each second that passes (saved up to 2.5 s for a busy moment).
  // (Each time he speaks, two readings are free of it: his order must not wait because an earlier window was slow.)
  // After each one the window rests at least four times as long as it took. A window that is slow to read (over 0.7 s,
  // twice: a very full sheet or page; its own program does that work, and stands still meanwhile) is left alone for a
  // minute: its list is read when an order asks for it, as before.
  [StructLayout(LayoutKind.Sequential)] public struct RC { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUT { public uint Size; public uint Time; }
  [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr H; public uint M; public IntPtr W; public IntPtr L; public uint T; public PT P; public uint X; }
  delegate void Notice(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint thread, uint time);
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr mod, Notice cb, uint pid, uint tid, uint flags);
  [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr h);
  [DllImport("user32.dll")] static extern bool PeekMessage(out MSG m, IntPtr h, uint min, uint max, uint remove);
  [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG m);
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUT i);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out PT p);
  [StructLayout(LayoutKind.Sequential)] public struct CURSOR { public int Size; public int Flags; public IntPtr H; public PT At; }
  [DllImport("user32.dll")] static extern bool GetCursorInfo(ref CURSOR c);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr p, IntPtr after, string cls, string title);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RC r);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr h);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll", EntryPoint = "GetWindowLong")] static extern int StyleOf(IntPtr h, int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  const int KEEP_MS = 1500; const double SHARE = 0.05; const double SAVED_MS = 2500;
  static volatile bool eyeOn = false; static int[] own = new int[0];
  static Regex noProgram = null, noTitle = null, noBrowserTitle = null, browsers = null;
  static volatile Seen seen = null; static long marks = 1; static long markAt = 0; static long soonUntil = 0; static long gaveAt = 0; static int free = 0; static volatile bool again = false;
  static volatile IntPtr target = IntPtr.Zero; static volatile bool allowed = false; static volatile bool full = false; static string skip = "";
  static volatile IntPtr reading = IntPtr.Zero; static volatile IntPtr watched = IntPtr.Zero; static long readingMark = 0; static long readingAt = 0; static int holding = 0;
  static long reads = 0, reused = 0, readMs = 0, notices = 0; static long lastTook = 0;
  static Thread pump = null, reader = null; static Notice onNotice = null; // (kept here: Windows calls it)
  static long Now() { return DateTime.UtcNow.Ticks / 10000; }
  static string TitleOf(IntPtr h) { var t = new StringBuilder(512); GetWindowText(h, t, 512); return t.ToString(); }
  static bool SamePlace(RC a, RC b) { return a.L == b.L && a.T == b.T && a.R == b.R && a.B == b.B; }
  /** The window may have changed: what was read before this moment is not handed out any more. */
  public static void Mark() { Interlocked.Exchange(ref markAt, Now()); Interlocked.Increment(ref marks); }
  static bool StillTrue(Seen s, IntPtr win) {
    if (s == null || s.Win != win || s.Mark != Interlocked.Read(ref marks) || Now() - s.At > KEEP_MS || s.Infos.Count == 0) return false;
    RC r; return GetWindowRect(win, out r) && SamePlace(r, s.Place) && TitleOf(win) == s.Title;
  }
  static Seen Ready(IntPtr win, int budgetMs) {
    if (!eyeOn) return null;
    if (StillTrue(seen, win)) return seen;
    // it is being read right now, and nothing changed since that began: this answer is nearer than a second reading
    // (longer than it may be kept is of no use: then the order's own reading is nearer)
    long until = Math.Min(Now() + budgetMs, Interlocked.Read(ref readingAt) + KEEP_MS);
    while (reading == win && readingMark == Interlocked.Read(ref marks) && Now() < until) Thread.Sleep(4);
    return StillTrue(seen, win) ? seen : null;
  }
  /** on: watch; mine: Khalfoun's own programs; the rest: what is never read (regular expressions). */
  public static void Eye(bool on, int[] mine, string programs, string titles, string browserTitles, string browserPrograms) {
    var o = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;
    own = mine ?? new int[0];
    noProgram = new Regex(programs, o); noTitle = new Regex(titles, o); noBrowserTitle = new Regex(browserTitles, o); browsers = new Regex(browserPrograms, o);
    target = IntPtr.Zero; seen = null; Mark();
    eyeOn = on;
    if (!on) return;
    if (pump == null || !pump.IsAlive) { pump = new Thread(Pump); pump.IsBackground = true; pump.Start(); }
    if (reader == null || !reader.IsAlive) { reader = new Thread(Reader); reader.IsBackground = true; reader.Priority = ThreadPriority.BelowNormal; reader.Start(); }
  }
  /** He began to speak, or opened the box: an order may follow within these milliseconds. */
  public static void Soon(int ms) {
    long n = Now(); Interlocked.Exchange(ref soonUntil, n + ms);
    if (n - gaveAt > 2500) { gaveAt = n; Interlocked.Exchange(ref free, 2); }
  }
  /** Changes whenever the window in front, or anything known to be in it, does. Empty while the eye is off. */
  public static string Stamp() { return eyeOn && target != IntPtr.Zero ? ((long)target) + ":" + Interlocked.Read(ref marks) : ""; }
  /** For the log and the checks: numbers only, never what a window says. */
  public static string EyeInfo() {
    var s = seen;
    return (eyeOn ? "on" : "off") + "\t" + Interlocked.Read(ref reads) + "\t" + Interlocked.Read(ref reused) + "\t" + Interlocked.Read(ref readMs) + "\t" + Interlocked.Read(ref lastTook) + "\t"
      + Interlocked.Read(ref notices) + "\t" + Interlocked.Read(ref marks) + "\t" + (allowed ? "read" : "skip " + skip) + "\t" + (s == null ? 0 : s.Infos.Count) + "\t" + (s != null && StillTrue(s, target) ? 1 : 0);
  }
  /** The process that draws what is in the window: a Store app sits inside another program's frame. 0: not there (yet). */
  static uint Drawer(IntPtr w) {
    uint pid; GetWindowThreadProcessId(w, out pid);
    var c = new StringBuilder(64); GetClassName(w, c, 64);
    if (c.ToString() != "ApplicationFrameWindow") return pid;
    IntPtr inner = FindWindowEx(w, IntPtr.Zero, "Windows.UI.Core.CoreWindow", null);
    if (inner == IntPtr.Zero) return 0;
    GetWindowThreadProcessId(inner, out pid); return pid;
  }
  static bool Mine(uint pid) { return Array.IndexOf(own, (int)pid) >= 0; }
  /** Whether this window may be read, and why not. */
  static bool May(IntPtr w, uint pid, string title) {
    var c = new StringBuilder(200); GetClassName(w, c, 200); string cls = c.ToString();
    skip = "";
    if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd") skip = "desktop";
    else if (cls == "screenClass" || cls == "PodiumParent") skip = "show"; // PowerPoint's slide show
    else {
      string name = "";
      try { using (var p = Process.GetProcessById((int)pid)) name = p.ProcessName; } catch { }
      if (name.Length == 0) skip = "unknown";
      else if (noProgram.IsMatch(name) || noTitle.IsMatch(title) || (browsers.IsMatch(name) && noBrowserTitle.IsMatch(title))) skip = "private";
    }
    return skip.Length == 0;
  }
  static bool Down(int k) { return (GetAsyncKeyState(k) & 0x8001) != 0; }
  static void Pump() {
    IntPtr h1 = IntPtr.Zero, h2 = IntPtr.Zero, h3 = IntPtr.Zero, h4 = IntPtr.Zero, h5 = IntPtr.Zero; uint hooked = 0; uint input = 0; PT at = new PT();
    string title = ""; RC place = new RC();
    onNotice = (hook, ev, h, obj, child, thread, time) => {
      if (obj == -8 || obj == -9) return; // the caret's blink and the mouse pointer
      Interlocked.Increment(ref notices); Mark();
    };
    while (true) {
      try {
        MSG m; while (PeekMessage(out m, IntPtr.Zero, 0, 0, 1)) DispatchMessage(ref m);
        uint pid = 0; IntPtr w = eyeOn ? GetForegroundWindow() : IntPtr.Zero;
        if (w != IntPtr.Zero) GetWindowThreadProcessId(w, out pid);
        bool mine = w != IntPtr.Zero && Mine(pid); // his own box is open: the window behind it is still the one an order is about
        var li = new LASTINPUT(); li.Size = 8; PT p;
        if (GetLastInputInfo(ref li) && GetCursorPos(out p)) {
          // (a finger or a pen on the board hides the pointer: what it does may move the page without a click)
          var ci = new CURSOR(); ci.Size = Marshal.SizeOf(typeof(CURSOR));
          bool down = Down(1) | Down(2) | Down(4) | (GetCursorInfo(ref ci) && (ci.Flags & 2) != 0);
          // a click, a wheel or a key in his program; moving the mouse alone changes nothing
          if (li.Time != input) { if (!mine && (down || (p.X == at.X && p.Y == at.Y))) Mark(); input = li.Time; at = p; }
        }
        if (w != IntPtr.Zero && !mine && w != target) {
          title = TitleOf(w); GetWindowRect(w, out place);
          bool may = May(w, pid, title);
          allowed = false; target = w; Mark(); again = true; allowed = may;
        } else if (target != IntPtr.Zero && eyeOn) {
          string t = TitleOf(target); RC r; bool there = GetWindowRect(target, out r);
          if (!there) { target = IntPtr.Zero; allowed = false; Mark(); }
          else if (t != title || !SamePlace(r, place)) {
            uint tp; GetWindowThreadProcessId(target, out tp);
            bool named = t != title; title = t; place = r; Mark();
            if (named) { bool may = May(target, tp, t); again = true; allowed = may; } // (the same browser went to his mail)
          }
        }
        full = target != IntPtr.Zero && place.L <= 0 && place.T <= 0 && place.R >= GetSystemMetrics(0) && place.B >= GetSystemMetrics(1) && (StyleOf(target, -16) & 0xC00000) != 0xC00000;
        uint want = eyeOn && allowed && target != IntPtr.Zero ? Drawer(target) : 0;
        if (want != hooked) {
          watched = IntPtr.Zero;
          foreach (var h in new IntPtr[] { h1, h2, h3, h4, h5 }) if (h != IntPtr.Zero) UnhookWinEvent(h);
          h1 = h2 = h3 = h4 = h5 = IntPtr.Zero; hooked = want;
          if (want != 0) {
            h1 = SetWinEventHook(0x8000, 0x8004, IntPtr.Zero, onNotice, want, 0, 2); // parts that came, went, showed, hid, changed order
            h2 = SetWinEventHook(0x0006, 0x0007, IntPtr.Zero, onNotice, want, 0, 2); // a menu opened, closed
            h3 = SetWinEventHook(0x0010, 0x0011, IntPtr.Zero, onNotice, want, 0, 2); // a dialog opened, closed
            h4 = SetWinEventHook(0x800A, 0x800A, IntPtr.Zero, onNotice, want, 0, 2); // a button became usable, a box was ticked
            h5 = SetWinEventHook(0x800C, 0x800C, IntPtr.Zero, onNotice, want, 0, 2); // a name changed
            Mark();
          }
        }
        // read only while the notices of its own program come in: what happened before they did is not known
        watched = hooked != 0 && h1 != IntPtr.Zero && h4 != IntPtr.Zero ? target : IntPtr.Zero;
      } catch { }
      Thread.Sleep(eyeOn ? 25 : 250);
    }
  }
  static void Reader() {
    double saved = SAVED_MS; long was = Now(); IntPtr dull = IntPtr.Zero; long dullMark = 0, dullAt = 0;
    IntPtr heavy = IntPtr.Zero; int heavyN = 0; long heavyAt = 0, endAt = 0, took = 0;
    while (true) {
      int rest = 25;
      try {
        long n = Now(); saved = Math.Min(SAVED_MS, saved + Math.Max(0, n - was) * SHARE); was = n;
        bool soon = n < Interlocked.Read(ref soonUntil);
        IntPtr w = target; long m = Interlocked.Read(ref marks); var s = seen;
        bool same = s != null && s.Win == w && s.Mark == m;
        if (!eyeOn) { rest = 250; seen = null; }
        else if (w == IntPtr.Zero || !allowed || (full && !soon)) { if (s != null) seen = null; rest = 60; }
        // a browser gives a new page's own buttons only after it was asked once: a new window or page is read twice
        else if (same && (soon ? n - s.At < 800 : !again || n - s.At < 1200)) rest = 25;
        else if (watched != w) rest = 25;
        else if (full && free <= 0) rest = 50; // a page or a film over the whole screen: only these two, when he speaks
        else if (dull == w && dullMark == m && (!soon || n - dullAt < 2000)) rest = 100; // it gave nothing, and nothing changed since
        else if (heavy == w && heavyN >= 2 && n - heavyAt < 60000) rest = 100;
        else if (n - endAt < took * 4) rest = 25;
        else if (n - Interlocked.Read(ref markAt) < (soon ? 200 : 600)) rest = 25; // still moving
        else if ((saved < (soon ? 0 : SAVED_MS / 2) && !(soon && free > 0)) || (!soon && !again && s != null && s.Win == w && n - s.At < 2000)) rest = 50;
        else if (holding > 0 || IsIconic(w) || !IsWindowVisible(w) || IsHungAppWindow(w)) rest = 100;
        else {
          if (soon && (saved < 0 || full)) Interlocked.Decrement(ref free);
          if (same) again = false;
          var x = new Seen(); x.Win = w; x.Mark = m; x.At = n; x.Title = TitleOf(w); GetWindowRect(w, out x.Place);
          readingMark = m; Interlocked.Exchange(ref readingAt, n); reading = w;
          try { ReadNow(x, 400); x.Took = Now() - n; if (x.Infos.Count > 0) { seen = x; } else { dull = w; dullMark = m; dullAt = Now(); } }
          catch { dull = w; dullMark = m; dullAt = Now(); x.Took = Now() - n; }
          finally { reading = IntPtr.Zero; }
          endAt = Now(); took = x.Took;
          if (x.Took > 700) { heavyN = heavy == w ? heavyN + 1 : 1; heavy = w; heavyAt = endAt; } else if (heavy == w) heavyN = 0;
          saved = Math.Max(-1500, saved - x.Took); Interlocked.Increment(ref reads); Interlocked.Add(ref readMs, x.Took); Interlocked.Exchange(ref lastTook, x.Took);
          rest = 10;
        }
      } catch { rest = 200; }
      Thread.Sleep(rest);
    }
  }
  static bool TextArea(AutomationElement.AutomationElementInformation c) {
    return c.IsEnabled && c.IsKeyboardFocusable && (c.ControlType == ControlType.Document || c.ControlType == ControlType.Edit);
  }
  // op: invoke (press / tick / choose / open), focus, set (fill a box). Returns "ok", or
  // "click:x,y" when the element has no way to be pressed except by a real click there.
  public static string Do(int i, string op, string text, int listGen) {
    if (listGen >= 0 && listGen != gen) throw new Exception("stale");
    if (i < 0 || i >= cache.Count || cacheWin == IntPtr.Zero || !IsWindow(cacheWin)) throw new Exception("stale");
    var el = cache[i];
    System.Windows.Rect r;
    AutomationElement.AutomationElementInformation cur;
    try { cur = el.Current; r = cur.BoundingRectangle; } catch { throw new Exception("stale"); }
    // the same element as in the list (type, name, place within 2 pixels), or nothing is done
    var was = cacheRect[i];
    if (Sig(cur) != cacheSig[i] || Math.Abs(r.X - was.X) > 2 || Math.Abs(r.Y - was.Y) > 2 || Math.Abs(r.Width - was.Width) > 2 || Math.Abs(r.Height - was.Height) > 2) throw new Exception("stale");
    if (cur.IsPassword) throw new Exception("secure");
    string center = "click:" + (int)(r.X + r.Width / 2) + "," + (int)(r.Y + r.Height / 2);
    object pat;
    if (op == "focus") { el.SetFocus(); return "ok"; }
    if (op == "set") {
      if (el.TryGetCurrentPattern(ValuePattern.Pattern, out pat) && !((ValuePattern)pat).Current.IsReadOnly) { el.SetFocus(); ((ValuePattern)pat).SetValue(text ?? ""); return "ok"; }
      // no value to set (a rich text area): put the caret there, and the caller pastes at it
      if (!el.TryGetCurrentPattern(ValuePattern.Pattern, out pat) && TextArea(el.Current)) { el.SetFocus(); return "paste"; }
      return center;
    }
    if (el.TryGetCurrentPattern(InvokePattern.Pattern, out pat)) { ((InvokePattern)pat).Invoke(); return "ok"; }
    if (el.TryGetCurrentPattern(TogglePattern.Pattern, out pat)) { ((TogglePattern)pat).Toggle(); return "ok"; }
    if (el.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pat)) { ((SelectionItemPattern)pat).Select(); return "ok"; }
    if (el.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out pat)) {
      var ec = (ExpandCollapsePattern)pat;
      if (ec.Current.ExpandCollapseState == ExpandCollapseState.Expanded) ec.Collapse(); else ec.Expand();
      return "ok";
    }
    return center;
  }
  // what the list said about element i (type, name, place, flags, dialog), for the executor's own check
  public static string Info(int i) {
    if (i < 0 || i >= cacheInfo.Count) throw new Exception("stale");
    return cacheInfo[i];
  }
  // the element under a screen point (physical pixels), climbing from a label to its button
  public static string At(int x, int y) {
    var el = AutomationElement.FromPoint(new System.Windows.Point(x, y));
    if (el == null) return "";
    var walker = TreeWalker.ControlViewWalker;
    var hit = el;
    for (int up = 0; up < 3 && hit != null && !Wanted.Contains(hit.Current.ControlType); up++) hit = walker.GetParent(hit);
    if (hit == null || !Wanted.Contains(hit.Current.ControlType)) hit = el;
    var c = hit.Current;
    var r = c.BoundingRectangle;
    string name = Clean(c.Name, 80);
    if (name.Length == 0) name = Clean(c.HelpText, 80);
    string flags = (c.IsPassword || el.Current.IsPassword) ? "p" : (c.IsEnabled ? "" : "d");
    string dialog = Pressable(c.ControlType) ? DialogOf(hit, null) : "";
    return c.ControlType.ProgrammaticName.Replace("ControlType.", "") + "\t" + name + "\t" + (int)r.X + "," + (int)r.Y + "," + (int)r.Width + "," + (int)r.Height + "\t" + flags + "\t" + dialog;
  }
}
"@
function Ui-List($a) {
  $w = [IntPtr]::Zero
  if ($a.hwnd) { if ([string]$a.hwnd -notmatch '^\d{1,20}$') { throw 'bad_window' }; $w = [IntPtr][long]$a.hwnd }
  # 5.11: a shorter budget for the quick glance that comes with look_screen
  $b = 2500
  if ($null -ne $a.budget) { $b = [Math]::Max(200, [Math]::Min(2500, [int]$a.budget)) }
  # 5.13: one request for the whole window first (quick); a window that refuses it, or is slow, is walked
  if ($a.quick) {
    # 5.15: what «عين حية» has ready is given at once, unless the caller wants it read now (after our own press)
    try { $q = [KUia]::Quick($w, 400, $b, [bool]$a.fresh) } catch { throw (Inner-Message $_) }
    if ($null -ne $q -and $q.Count -gt 0) { return ("G`t" + [KUia]::Gen + "`n" + ($q -join "`n")) }
  }
  try { $lines = [KUia]::List($w, 250, $b); return ("G`t" + [KUia]::Gen + "`n" + ($lines -join "`n")) } catch { throw (Inner-Message $_) }
}
# a .NET method's own message («stale», «no_window») rather than PowerShell's wrapper around it
function Inner-Message($e) { $x = $e.Exception; while ($x.InnerException) { $x = $x.InnerException }; return [string]$x.Message }
function Eye-Do($a) {
  if ($null -ne $a.on) {
    $own = [int[]]@($a.own | Where-Object { [string]$_ -match '^\d{1,9}$' })
    try { [KUia]::Eye([bool]$a.on, $own, [string]$a.programs, [string]$a.titles, [string]$a.browserTitles, [string]$a.browsers) } catch { throw (Inner-Message $_) }
  }
  if ($a.soon) { [KUia]::Soon([Math]::Max(0, [Math]::Min(20000, [int]$a.soon))) }
  return [KUia]::EyeInfo()
}
function Ui-Info($a) {
  $i = [int]$a.index
  try { return [KUia]::Info($i) } catch { throw (Inner-Message $_) }
}
function Ui-At($a) {
  $p = Check-Point $a.x $a.y
  try { return [KUia]::At($p[0], $p[1]) } catch { return '' }
}
function Ui-Do($a) {
  $i = [int]$a.index
  $op = [string]$a.op
  if ($op -notin @('invoke', 'focus', 'set')) { throw 'bad_op' }
  $g = -1
  if ($null -ne $a.gen) { $g = [int]$a.gen }
  try { return [KUia]::Do($i, $op, [string]$a.text, $g) } catch { throw (Inner-Message $_) }
}

# ---- 3.20 a document's own text through UI Automation (Word, Edge/Chrome pages and PDFs):
# the visible lines with their boxes and the teacher's selection, for the screen state. Built on
# first use only, apart from KUia, so a problem here can never break the other hands.
$script:KTextSource = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Automation;
using System.Windows.Automation.Text;
public static class KText {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  static string Clean(string s, int max) {
    if (s == null) return "";
    s = s.Replace("\t", " ").Replace("\r", " ").Replace("\n", " ").Trim();
    return s.Length > max ? s.Substring(0, max) : s;
  }
  static string Box(System.Windows.Rect[] rs) {
    double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    foreach (var q in rs) {
      if (q.IsEmpty || q.Width < 1 || q.Height < 1) continue;
      x0 = Math.Min(x0, q.X); y0 = Math.Min(y0, q.Y); x1 = Math.Max(x1, q.X + q.Width); y1 = Math.Max(y1, q.Y + q.Height);
    }
    if (x1 <= x0 || y1 <= y0) return null;
    return (int)x0 + "," + (int)y0 + "," + (int)(x1 - x0) + "," + (int)(y1 - y0);
  }
  static AutomationElement FindText(AutomationElement root, bool useFocus) {
    if (useFocus) try {
      var f = AutomationElement.FocusedElement;
      object p;
      if (f != null && f.Current.ProcessId == root.Current.ProcessId && f.TryGetCurrentPattern(TextPattern.Pattern, out p)) return f;
    } catch { }
    try { return root.FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.IsTextPatternAvailableProperty, true)); } catch { return null; }
  }
  // "S\ttext\tx,y,w,h" for the selection, "L\ttext\tx,y,w,h" for each visible line (physical pixels);
  // "#OWN" when the window in front belongs to one of skip (Khalfoun's own processes: never the page)
  // 5.12: useFocus false never asks which element has the focus (the focus may move to Khalfoun's
  // own command box in that moment, and asking his Chromium window turns on its accessibility, which
  // can drop the keys being typed there); the first text control of the window in front is read.
  public static List<string> Read(int maxLines, int budgetMs, int[] skip, bool useFocus) {
    var task = Task.Run<List<string>>(() => {
      var res = new List<string>();
      IntPtr w = GetForegroundWindow();
      if (w == IntPtr.Zero) return res;
      // Khalfoun's own window is known by its process id before UI Automation touches it
      uint wp; GetWindowThreadProcessId(w, out wp);
      if (skip != null && Array.IndexOf(skip, (int)wp) >= 0) { res.Add("#OWN"); return res; }
      // 5.3: a window closing under us throws here: no text, not an error
      AutomationElement root;
      try { root = AutomationElement.FromHandle(w); } catch { return res; }
      try { if (skip != null && Array.IndexOf(skip, root.Current.ProcessId) >= 0) { res.Add("#OWN"); return res; } } catch { return res; }
      var el = FindText(root, useFocus);
      if (el == null) return res;
      var tp = (TextPattern)el.GetCurrentPattern(TextPattern.Pattern);
      var clock = Stopwatch.StartNew();
      try {
        foreach (var sel in tp.GetSelection()) {
          string t = Clean(sel.GetText(400), 400);
          if (t.Length == 0) continue;
          string b = Box(sel.GetBoundingRectangles());
          if (b != null) res.Add("S\t" + t + "\t" + b);
        }
      } catch { }
      TextPatternRange[] vis;
      try { vis = tp.GetVisibleRanges(); } catch { vis = new TextPatternRange[0]; }
      foreach (var vr in vis) {
        var r = vr.Clone();
        r.MoveEndpointByRange(TextPatternRangeEndpoint.End, r, TextPatternRangeEndpoint.Start);
        int guard = 0;
        while (res.Count < maxLines && clock.ElapsedMilliseconds < budgetMs && guard++ < maxLines * 2) {
          var line = r.Clone();
          line.ExpandToEnclosingUnit(TextUnit.Line);
          if (line.CompareEndpoints(TextPatternRangeEndpoint.Start, vr, TextPatternRangeEndpoint.End) >= 0) break;
          string t = Clean(line.GetText(300), 300);
          string b = Box(line.GetBoundingRectangles());
          if (t.Length > 0 && b != null) res.Add("L\t" + t + "\t" + b);
          if (r.Move(TextUnit.Line, 1) == 0) break;
        }
      }
      return res;
    });
    if (!task.Wait(budgetMs + 500)) throw new Exception("timeout");
    return task.Result;
  }
}
'@
$script:ktext = 0 # 0 not built yet, 1 ready, -1 failed to build (never tried again)
# 5.12: built when Khalfoun starts (text_ready), not in the middle of the person's typing: building
# runs the C# compiler, and in the installed app that once spoiled the command typed right after.
function Build-KText {
  if ($script:ktext -eq -1) { throw 'unsupported' }
  if ('KText' -as [type]) { $script:ktext = 1; return } # (built already, by the hands or by the reading beside them)
  if ($script:ktext -eq 0) {
    try { Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase -TypeDefinition $script:KTextSource; $script:ktext = 1 } catch { $script:ktext = -1; throw 'unsupported' }
  }
}
function Ui-Text($a) {
  Build-KText
  # Khalfoun's own process ids (from main): his window is never read as the page
  [int[]]$skip = @($a.skip | Where-Object { "$_" -match '^\d{1,9}$' } | ForEach-Object { [int]$_ })
  $focus = -not ($a.focus -eq $false)
  try { return ([KText]::Read(140, 1200, $skip, $focus) -join "`n") } catch { throw (Inner-Message $_) }
}

function Win-List {
  $lines = foreach ($l in [KWin]::List()) {
    $f = $l.Split("`t", 5)
    "$($f[0])`t$([KWin]::NameOf([uint32]$f[1]))`t$($f[2])`t$($f[3])`t$($f[4])"
  }
  return ($lines -join "`n")
}
# 5.18: the screen's brightness, the exact volume and the keyboard's language: fixed things only.
function Pc-Set($a) {
  switch ([string]$a.what) {
    'brightness' {
      $now = $null
      try { $now = Get-WmiObject -Namespace 'root/WMI' -Class WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1 } catch { throw 'no_brightness' }
      if ($null -eq $now) { throw 'no_brightness' }
      $v = [int]$now.CurrentBrightness
      switch ([string]$a.value) { 'up' { $v += 20 } 'down' { $v -= 20 } default { $v = [int]$a.value } }
      $v = [Math]::Max(5, [Math]::Min(100, $v))
      $m = Get-WmiObject -Namespace 'root/WMI' -Class WmiMonitorBrightnessMethods -ErrorAction Stop | Select-Object -First 1
      if ($null -eq $m) { throw 'no_brightness' }
      [void]$m.WmiSetBrightness(0, [byte]$v)
      return $v
    }
    'volume' {
      # each press of the volume keys is two of a hundred: all the way down, then up to the number
      $n = [Math]::Max(0, [Math]::Min(100, [int]$a.value))
      for ($i = 0; $i -lt 50; $i++) { [K.H]::keybd_event(0xAE, 0, 0, [UIntPtr]::Zero); [K.H]::keybd_event(0xAE, 0, 2, [UIntPtr]::Zero) }
      for ($i = 0; $i -lt [Math]::Round($n / 2); $i++) { [K.H]::keybd_event(0xAF, 0, 0, [UIntPtr]::Zero); [K.H]::keybd_event(0xAF, 0, 2, [UIntPtr]::Zero) }
      return $n
    }
    'language' {
      if ([string]$a.value -notin @('ar', 'en')) { throw 'bad_value' }
      if (-not [KWin]::Language([string]$a.value -eq 'ar')) { throw 'no_language' }
      return $a.value
    }
    default { throw 'bad_value' }
  }
}
# 5.18: the files picked in the folder window in front, and the sticks in the computer
function Picked-Files {
  $f = [string][KWin]::Front(); $part = $f -split "`t"; $h = $part[0]; $title = [string]$part[5]
  $sh = New-Object -ComObject Shell.Application
  # Windows 11: every tab of a folder window is one of these, all with the same number. The one he looks at gives the window its title.
  $tabs = 0; $shown = 0; $picks = @(); $here = ''; $o = @()
  foreach ($w in $sh.Windows()) {
    if ([string]$w.HWND -ne $h) { continue }
    $tabs++
    $o = @(); foreach ($i in $w.Document.SelectedItems()) { if ($i.IsFileSystem) { $o += [string]$i.Path } }
    if ($o.Count -gt 0) { $picks += ($o -join "`n") }
    if ([string]$w.LocationName -and $title.StartsWith([string]$w.LocationName)) { $shown++; $here = ($o -join "`n") }
  }
  if ($tabs -eq 0) { throw 'no_explorer' }
  if ($tabs -eq 1) { return ($o -join "`n") }
  if ($shown -eq 1) { return $here }
  if ($picks.Count -gt 1) { throw 'many_tabs' }
  return ($picks -join "`n")
}
function Win-Do($a) {
  if ([string]$a.hwnd -notmatch '^\d{1,20}$') { throw 'bad_window' }
  $w = [IntPtr][long]$a.hwnd
  if (-not [KWin]::IsWindow($w)) { throw 'no_window' }
  switch ([string]$a.op) {
    'focus' { return [KWin]::Focus($w) }
    'minimize' { [void][KWin]::ShowWindow($w, 6); return $true }
    'maximize' { [void][KWin]::ShowWindow($w, 3); [void][KWin]::Focus($w); return $true }
    'restore' { [void][KWin]::ShowWindow($w, 9); [void][KWin]::Focus($w); return $true }
    'left' { $r = [KWin]::Half($w, $false); [void][KWin]::Focus($w); return $r }
    'right' { $r = [KWin]::Half($w, $true); [void][KWin]::Focus($w); return $r }
    'close' { [void][KWin]::PostMessage($w, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero); return $true }
    default { throw 'bad_op' }
  }
}

$LEFTDOWN = 0x02; $LEFTUP = 0x04; $RIGHTDOWN = 0x08; $RIGHTUP = 0x10; $MIDDOWN = 0x20; $MIDUP = 0x40; $WHEEL = 0x0800; $HWHEEL = 0x1000
$KEYUP = 0x02; $EXT = 0x01

$VK = @{
  ctrl = 0x11; alt = 0x12; shift = 0x10; win = 0x5B
  enter = 0x0D; tab = 0x09; esc = 0x1B; escape = 0x1B; space = 0x20; backspace = 0x08; delete = 0x2E; del = 0x2E; insert = 0x2D
  home = 0x24; end = 0x23; pageup = 0x21; pagedown = 0x22; left = 0x25; up = 0x26; right = 0x27; down = 0x28
  printscreen = 0x2C; capslock = 0x14; menu = 0x5D; apps = 0x5D
  plus = 0xBB; equal = 0xBB; minus = 0xBD; comma = 0xBC; period = 0xBE; dot = 0xBE; slash = 0xBF; semicolon = 0xBA; quote = 0xDE
  bracketleft = 0xDB; bracketright = 0xDD; backslash = 0xDC; backquote = 0xC0
  volumemute = 0xAD; volumedown = 0xAE; volumeup = 0xAF; medianext = 0xB0; mediaprev = 0xB1; mediaplay = 0xB3
}
$EXTENDED = @(0x2E, 0x2D, 0x24, 0x23, 0x21, 0x22, 0x25, 0x26, 0x27, 0x28, 0x5B, 0x5D)

function Vk-Of([string]$k) {
  $k = $k.ToLowerInvariant()
  if ($VK.ContainsKey($k)) { return [int]$VK[$k] }
  if ($k -match '^[a-z]$') { return [int][char]$k.ToUpperInvariant() }
  if ($k -match '^[0-9]$') { return [int][char]$k }
  if ($k -match '^f([1-9]|1[0-2])$') { return 0x6F + [int]$Matches[1] }
  throw 'bad_key'
}

function Key-Down([int]$vk) { $f = 0; if ($EXTENDED -contains $vk) { $f = $EXT }; [K.H]::keybd_event([byte]$vk, 0, $f, [UIntPtr]::Zero) }
function Key-Up([int]$vk) { $f = $KEYUP; if ($EXTENDED -contains $vk) { $f = $f -bor $EXT }; [K.H]::keybd_event([byte]$vk, 0, $f, [UIntPtr]::Zero) }

function Press([string]$combo, [int]$times) {
  $parts = @($combo.Split('+') | Where-Object { $_ -ne '' })
  if ($parts.Count -lt 1 -or $parts.Count -gt 4) { throw 'bad_key' }
  $vks = @($parts | ForEach-Object { Vk-Of $_ })
  if ($vks -contains 0x1B) { [KWin]::OwnEsc() } # Khalfoun's own Esc is not the teacher's
  for ($n = 0; $n -lt [Math]::Max(1, [Math]::Min(50, $times)); $n++) {
    foreach ($v in $vks) { Key-Down $v; Start-Sleep -Milliseconds 12 }
    [array]::Reverse($vks)
    foreach ($v in $vks) { Key-Up $v; Start-Sleep -Milliseconds 8 }
    [array]::Reverse($vks)
    Start-Sleep -Milliseconds 25
  }
}

function Check-Point($x, $y) {
  $x = [int]$x; $y = [int]$y
  $vx = [K.H]::GetSystemMetrics(76); $vy = [K.H]::GetSystemMetrics(77); $vw = [K.H]::GetSystemMetrics(78); $vh = [K.H]::GetSystemMetrics(79)
  if ($x -lt $vx -or $y -lt $vy -or $x -ge ($vx + $vw) -or $y -ge ($vy + $vh)) { throw 'off_screen' }
  return @($x, $y)
}

function Mouse-Flags([string]$button) {
  switch ($button) {
    'right' { return @($RIGHTDOWN, $RIGHTUP) }
    'middle' { return @($MIDDOWN, $MIDUP) }
    default { return @($LEFTDOWN, $LEFTUP) }
  }
}

function Click($a) {
  $p = Check-Point $a.x $a.y
  [void][K.H]::SetCursorPos($p[0], $p[1])
  Start-Sleep -Milliseconds 40
  $f = Mouse-Flags ([string]$a.button)
  $count = 1; if ($a.double) { $count = 2 }; if ($a.triple) { $count = 3 }
  $mods = @(); if ($a.modifiers) { $mods = @(([string]$a.modifiers).Split('+') | Where-Object { $_ } | ForEach-Object { Vk-Of $_ }) }
  foreach ($m in $mods) { Key-Down $m }
  for ($i = 0; $i -lt $count; $i++) {
    [K.H]::mouse_event($f[0], 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30
    [K.H]::mouse_event($f[1], 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60
  }
  foreach ($m in $mods) { Key-Up $m }
}

function Drag($a) {
  $p1 = Check-Point $a.x1 $a.y1; $p2 = Check-Point $a.x2 $a.y2
  [void][K.H]::SetCursorPos($p1[0], $p1[1]); Start-Sleep -Milliseconds 60
  [K.H]::mouse_event($LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 80
  $steps = 24
  for ($i = 1; $i -le $steps; $i++) {
    $x = [int]($p1[0] + ($p2[0] - $p1[0]) * $i / $steps); $y = [int]($p1[1] + ($p2[1] - $p1[1]) * $i / $steps)
    [void][K.H]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 12
  }
  Start-Sleep -Milliseconds 60
  [K.H]::mouse_event($LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
}

# ---- Reading the screen (Windows' own OCR), kept loaded between looks: the first look pays
# for loading WinRT, the next ones only for reading.
$script:ocrReady = $false
function Ocr-Init {
  if ($script:ocrReady) { return }
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $script:asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
  $null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
  # the Arabic engine and the English one, both kept: Arabic words come from the first, Latin
  # letters, digits and maths symbols from the second (merged in core/screen-text.js)
  $script:engines = @()
  if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported([Windows.Globalization.Language]::new('ar'))) { $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('ar')); if ($e) { $script:engines += $e } }
  foreach ($tag in @('en-US', 'en-GB', 'en')) {
    if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported([Windows.Globalization.Language]::new($tag))) { $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($tag)); if ($e) { $script:engines += $e; break } }
  }
  if ($script:engines.Count -eq 0) { $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages(); if ($e) { $script:engines += $e } }
  $script:engine = $null
  if ($script:engines.Count -gt 0) { $script:engine = $script:engines[0] }
  $script:ocrReady = $true
}
function Ocr-Info {
  Ocr-Init
  $max = 0
  try { $max = [int][Windows.Media.Ocr.OcrEngine]::MaxImageDimension } catch { }
  return @{ ok = [bool]$script:engine; langs = @($script:engines | ForEach-Object { [string]$_.RecognizerLanguage.LanguageTag }); max = $max }
}
function Await-Op($op, [Type]$type) { $t = $script:asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
function Ocr-Read([string]$path, $langs) {
  if (-not (Test-Path -LiteralPath $path)) { throw 'no_file' }
  Ocr-Init
  if (-not $script:engine) { return '#NOENGINE' }
  $file = Await-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
  $stream = Await-Op ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  try {
    $decoder = Await-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await-Op ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $results = @()
    foreach ($eng in $script:engines) {
      $tag = [string]$eng.RecognizerLanguage.LanguageTag
      if ($langs -and $langs.Count -gt 0 -and -not ($langs | Where-Object { $tag.ToLower().StartsWith([string]$_) })) { continue }
      $results += ,@($tag, (Await-Op ($eng.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])))
    }
    if ($results.Count -eq 0) { $results += ,@([string]$script:engine.RecognizerLanguage.LanguageTag, (Await-Op ($script:engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult]))) }
  } finally { $stream.Dispose() }
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.AppendLine('#LANG ' + $results[0][0])
  [void]$sb.AppendLine('#LANGS ' + (($results | ForEach-Object { $_[0] }) -join ' '))
  foreach ($line in $results[0][1].Lines) { [void]$sb.AppendLine($line.Text) }
  foreach ($res in $results) {
    $n = 0
    foreach ($line in $res[1].Lines) {
      foreach ($w in $line.Words) { $r = $w.BoundingRect; [void]$sb.AppendLine('#W ' + $res[0] + ' ' + $n + ' ' + [int]$r.X + ' ' + [int]$r.Y + ' ' + [int]$r.Width + ' ' + [int]$r.Height + ' ' + $w.Text) }
      $n++
    }
  }
  return $sb.ToString()
}

function Send-Answer($id, [bool]$ok, $data, [string]$err) {
  $o = [ordered]@{ id = $id; ok = $ok; data = $data; error = $err }
  $json = $o | ConvertTo-Json -Compress -Depth 6
  [Console]::Out.WriteLine([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))
  [Console]::Out.Flush()
}

# ---- 5.15 reading beside the hands: Windows' OCR takes half a second to two, and in a lesson it starts when he
# stops talking, just when his order is about to come. Until now the press waited behind it. The same functions
# run in a second runspace of this process, one job at a time, and answer by themselves.
$script:jobs = $null
function Side-Do($j) {
  try {
    $a = $j.args; $data = $null
    switch ([string]$j.op) {
      'ocr' { $data = Ocr-Read ([string]$a.path) @($a.langs | Where-Object { $_ -match '^[a-z]{2}$' }) }
      'ocr_init' { $data = Ocr-Info }
      'ui_text' { $data = Ui-Text $a }
    }
    Send-Answer $j.id $true $data ''
  } catch {
    $msg = [string]$_.Exception.Message
    if ($msg -notmatch '^(no_file|no_window|unsupported|timeout)$') { $msg = 'input: ' + $msg }
    Send-Answer $j.id $false $null $msg
  }
}
function Side-Start {
  $iss = [System.Management.Automation.Runspaces.InitialSessionState]::CreateDefault()
  foreach ($n in @('Ocr-Init', 'Ocr-Info', 'Await-Op', 'Ocr-Read', 'Build-KText', 'Ui-Text', 'Inner-Message', 'Send-Answer', 'Side-Do')) {
    $iss.Commands.Add((New-Object System.Management.Automation.Runspaces.SessionStateFunctionEntry($n, (Get-Item -LiteralPath "function:$n").Definition)))
  }
  $rs = [System.Management.Automation.Runspaces.RunspaceFactory]::CreateRunspace($iss)
  $rs.Open()
  $script:jobs = New-Object 'System.Collections.Concurrent.BlockingCollection[object]'
  $rs.SessionStateProxy.SetVariable('jobs', $script:jobs)
  $rs.SessionStateProxy.SetVariable('KTextSource', $script:KTextSource)
  $rs.SessionStateProxy.SetVariable('ktext', 0)
  $rs.SessionStateProxy.SetVariable('ocrReady', $false)
  $rs.SessionStateProxy.SetVariable('ErrorActionPreference', 'Stop')
  $script:sidePs = [powershell]::Create()
  $script:sidePs.Runspace = $rs
  [void]$script:sidePs.AddScript('foreach ($j in $jobs.GetConsumingEnumerable()) { Side-Do $j }')
  [void]$script:sidePs.BeginInvoke()
}
function Side($req) {
  if ($null -eq $script:jobs) { Side-Start }
  $script:jobs.Add($req)
}

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $id = 0; $acts = $false
  try {
    $req = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line)) | ConvertFrom-Json
    $id = $req.id
    $a = $req.args
    $data = $null
    if ([string]$req.op -in @('ocr', 'ocr_init') -or ([string]$req.op -eq 'ui_text' -and $a.side)) { Side $req; continue }
    $acts = [string]$req.op -in @('click', 'drag', 'scroll', 'keys', 'win_do', 'ui_do')
    if ($acts) { [KUia]::Mark() } # 5.15: what the eye read before our own act is not true after it
    switch ([string]$req.op) {
      'ping' { $data = 'pong' }
      'click' { Click $a }
      'move' { $p = Check-Point $a.x $a.y; [void][K.H]::SetCursorPos($p[0], $p[1]) }
      'drag' { Drag $a }
      'scroll' {
        $p = Check-Point $a.x $a.y; [void][K.H]::SetCursorPos($p[0], $p[1]); Start-Sleep -Milliseconds 40
        $n = [Math]::Max(1, [Math]::Min(30, [int]$a.amount))
        $flag = $WHEEL; $sign = 1
        switch ([string]$a.direction) { 'down' { $sign = -1 } 'left' { $flag = $HWHEEL; $sign = -1 } 'right' { $flag = $HWHEEL } }
        for ($i = 0; $i -lt $n; $i++) { [K.H]::mouse_event($flag, 0, 0, 120 * $sign, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30 }
      }
      'keys' { Press ([string]$a.keys) ([int]$a.times) }
      'win_list' { $data = Win-List }
      'win_do' { $data = Win-Do $a }
      'pc' { $data = Pc-Set $a }
      'picked' { $data = Picked-Files }
      'sticks' { $data = (([IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Removable' -and $_.IsReady } | ForEach-Object { $_.Name }) -join "`n") }
      # 5.13 the pilot: the window in front and how many times Esc was pressed twice (watched while he works)
      'front' { $e = [KWin]::EscStops; if ($a.arm) { $e = [KWin]::Arm([Math]::Max(500, [Math]::Min(60000, [int]$a.arm))) }; $data = "$e`n" + [KWin]::Front() + "`n" + [KUia]::Stamp() }
      # 5.15 «عين حية»: {on, own, programs, titles, browserTitles, browsers} turns it on or off, {soon: ms} says an order is near; answers with its numbers
      'eye' { $data = Eye-Do $a }
      'ui_list' { $data = Ui-List $a }
      'ui_do' { $data = Ui-Do $a }
      'ui_text' { $data = Ui-Text $a }
      'text_ready' { Build-KText; $data = 'ready' }
      'ui_info' { $data = Ui-Info $a }
      'ui_at' { $data = Ui-At $a }
      'cursor' { $pt = New-Object K.H+POINT; [void][K.H]::GetCursorPos([ref]$pt); $data = @{ x = $pt.X; y = $pt.Y } }
      default { throw 'bad_op' }
    }
    if ($acts) { [KUia]::Mark() }
    Send-Answer $id $true $data ''
  } catch {
    if ($acts) { [KUia]::Mark() }
    $msg = [string]$_.Exception.Message
    if ($msg -notmatch '^(bad_op|bad_key|bad_value|no_brightness|no_language|no_explorer|many_tabs|off_screen|no_file|bad_window|no_window|stale|secure|unsupported|timeout)$') { $msg = 'input: ' + $msg }
    Send-Answer $id $false $null $msg
  }
}
# Khalfoun is gone (its line closed): this helper goes too, whatever the reader beside it or the eye still has open
[Environment]::Exit(0)
