// Mouse events only: no keyboard hook, persistence, or network access.
using System;
using System.Diagnostics;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
using System.Threading;

internal static class MouseHook {
    private const int WH_MOUSE_LL = 14, WM_MOUSEMOVE = 0x0200, WM_LBUTTONDOWN = 0x0201, WM_LBUTTONUP = 0x0202, WM_QUIT = 0x0012;
    private static readonly HookProc Callback = Hook;
    private static IntPtr hook = IntPtr.Zero;
    private static bool pressed;
    private static long lastMove;
    private static readonly Stopwatch Clock = Stopwatch.StartNew();
    private static readonly BlockingCollection<string> Output = new BlockingCollection<string>(1024);
    private delegate IntPtr HookProc(int code, IntPtr message, IntPtr data);
    [StructLayout(LayoutKind.Sequential)] private struct Point { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] private struct HookData { public Point Pt; public uint MouseData, Flags, Time; public UIntPtr ExtraInfo; }
    [StructLayout(LayoutKind.Sequential)] private struct Message { public IntPtr Hwnd; public uint Msg; public UIntPtr WParam; public IntPtr LParam; public uint Time; public Point Pt; public uint Private; }
    [DllImport("user32.dll", SetLastError = true)] private static extern IntPtr SetWindowsHookEx(int id, HookProc callback, IntPtr module, uint threadId);
    [DllImport("user32.dll", SetLastError = true)] private static extern bool UnhookWindowsHookEx(IntPtr handle);
    [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr handle, int code, IntPtr message, IntPtr data);
    [DllImport("user32.dll", SetLastError = true)] private static extern int GetMessage(out Message msg, IntPtr window, uint min, uint max);
    [DllImport("user32.dll", SetLastError = true)] private static extern bool PostThreadMessage(uint thread, uint msg, UIntPtr wParam, IntPtr lParam);
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr GetModuleHandle(string name);
    private static IntPtr Hook(int code, IntPtr message, IntPtr data) {
        if (code >= 0) {
            int type = message.ToInt32();
            bool emit = false; char action = ' ';
            if (type == WM_LBUTTONDOWN) { pressed = true; action = 'D'; emit = true; lastMove = Clock.ElapsedMilliseconds; }
            else if (type == WM_LBUTTONUP && pressed) { pressed = false; action = 'U'; emit = true; }
            else if (type == WM_MOUSEMOVE && pressed && Clock.ElapsedMilliseconds - lastMove >= 16) { action = 'M'; emit = true; lastMove = Clock.ElapsedMilliseconds; }
            if (emit) {
                HookData evt = (HookData)Marshal.PtrToStructure(data, typeof(HookData));
                Output.TryAdd(String.Format("{0} {1} {2}", action, evt.Pt.X, evt.Pt.Y));
            }
        }
        return CallNextHookEx(hook, code, message, data);
    }
    private static int Main() {
        Console.Out.Flush();
        // GetMessage creates this thread's message queue before the stdin monitor is started.
        Message unused; PeekMessage(out unused, IntPtr.Zero, 0, 0, 0);
        uint thread = GetCurrentThreadId();
        hook = SetWindowsHookEx(WH_MOUSE_LL, Callback, GetModuleHandle(null), 0);
        if (hook == IntPtr.Zero) { Console.Error.WriteLine("鼠标钩子启动失败: " + Marshal.GetLastWin32Error()); return 1; }
        Console.WriteLine("READY"); Console.Out.Flush();
        Thread writer = new Thread(delegate() { try { foreach (string line in Output.GetConsumingEnumerable()) { Console.WriteLine(line); Console.Out.Flush(); } } catch { } });
        writer.IsBackground = true; writer.Start();
        // A closed parent pipe ends the helper even if the parent crashes.
        Thread monitor = new Thread(delegate() { try { while (Console.ReadLine() != null) { } } catch { } PostThreadMessage(thread, WM_QUIT, UIntPtr.Zero, IntPtr.Zero); });
        monitor.IsBackground = true; monitor.Start();
        Message msg; int result;
        while ((result = GetMessage(out msg, IntPtr.Zero, 0, 0)) > 0) { }
        UnhookWindowsHookEx(hook);
        return result < 0 ? 1 : 0;
    }
    [DllImport("user32.dll")] private static extern bool PeekMessage(out Message msg, IntPtr window, uint min, uint max, uint remove);
}
