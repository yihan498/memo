# Memo 界面测试：在 Windows 侧启动一个「调试实例」，按指定时间点截取窗口，再只关掉这个实例。
# 由 ui-check.sh 调用；也可以单独运行：
#   powershell -NoProfile -ExecutionPolicy Bypass -File capture.ps1 -Project D:\...\memo -DataDir ...\.testdata -Out ...\shots -Shots 5
param(
    [Parameter(Mandatory)] [string] $Project,
    [Parameter(Mandatory)] [string] $DataDir,
    [Parameter(Mandatory)] [string] $Out,
    [string] $Eval = '',
    [string] $PopupEval = '',
    [string] $Shots = '5',      # 逗号分隔的秒数（从启动算起），如 "4,14"
    [double] $Scale = 0.5       # 截图缩放（高 DPI 屏原图很大，默认缩一半）
)
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class W32 {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
    public delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
}
"@
[W32]::SetProcessDPIAware() | Out-Null   # 拿物理像素尺寸，和 PrintWindow 输出一致

$electron = Join-Path $Project 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $electron)) { throw "electron.exe not found: $electron (先在 Windows 侧 npm install)" }
New-Item -ItemType Directory -Force -Path $Out | Out-Null

$fgBefore = [W32]::GetForegroundWindow()
$t0 = Get-Date
$env:TODO_DATA_DIR = $DataDir
$env:TODO_DEBUG_EVAL = $Eval
$env:TODO_DEBUG_POPUP_EVAL = $PopupEval
$proc = Start-Process -FilePath $electron -ArgumentList "`"$Project`"" -PassThru

function Get-TestInstances {
    # 只认本项目、且在本次启动之后创建的 electron 进程 —— 绝不误伤正在用的真实 Memo
    Get-Process electron -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -like "$Project*" -and $_.StartTime -ge $t0.AddSeconds(-1) }
}

try {
    $times = $Shots.Split(',') | ForEach-Object { [double]$_.Trim() } | Sort-Object
    $i = 0
    $script:main = $null
    foreach ($t in $times) {
        $i++
        $wait = $t - ((Get-Date) - $t0).TotalSeconds
        if ($wait -gt 0) { Start-Sleep -Milliseconds ([int]($wait * 1000)) }

        # 主窗口句柄只认一次：MainWindowHandle 可能漂到 tooltip 之类的小窗口上
        # 取调试实例里面积最大的可见窗口：定时提醒小窗也是宽于 200 的置顶窗口，不能先到先得
        if (-not $script:main) {
            $mpids = @(@($proc) + @(Get-TestInstances) | ForEach-Object { [uint32]$_.Id })
            $script:best = 0
            [W32]::EnumWindows({ param($h, $l)
                $wp = [uint32]0; [W32]::GetWindowThreadProcessId($h, [ref]$wp) | Out-Null
                if ($mpids -contains $wp -and [W32]::IsWindowVisible($h)) {
                    $rc = New-Object W32+RECT
                    [W32]::GetWindowRect($h, [ref]$rc) | Out-Null
                    $a = ($rc.R - $rc.L) * ($rc.B - $rc.T)
                    if (($rc.R - $rc.L) -ge 200 -and $a -gt $script:best) { $script:best = $a; $script:main = $h }
                }
                return $true }, [IntPtr]::Zero) | Out-Null
        }
        if (-not $script:main) { Write-Output "SHOT $i FAIL: window not found at ${t}s"; continue }

        $r = New-Object W32+RECT
        [W32]::GetWindowRect($script:main, [ref]$r) | Out-Null
        $w = $r.R - $r.L; $hh = $r.B - $r.T
        $bmp = New-Object System.Drawing.Bitmap $w, $hh
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        # PrintWindow 只取这个窗口自己的内容：被别的窗口挡住也不会截到别人的屏幕（隐私 + 准确）
        # 2 = PW_RENDERFULLCONTENT（Chromium / Electron 需要）
        $hdc = $g.GetHdc()
        $ok = [W32]::PrintWindow($script:main, $hdc, 2)
        $g.ReleaseHdc($hdc)
        if (-not $ok) { Write-Output "SHOT $i FAIL: PrintWindow failed"; $g.Dispose(); $bmp.Dispose(); continue }
        $outBmp = New-Object System.Drawing.Bitmap $bmp, ([int]($w * $Scale)), ([int]($hh * $Scale))
        $file = Join-Path $Out ("shot{0}.png" -f $i)
        $outBmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
        $g.Dispose(); $bmp.Dispose(); $outBmp.Dispose()
        $top = ([W32]::GetWindowLong($script:main, -20) -band 8) -ne 0   # WS_EX_TOPMOST：系统认定的「置顶」
        Write-Output "SHOT $i OK ${t}s $file topmost=$top"

        # 同一个调试实例的其他可见窗口（如定时提醒的右下角小窗）另存为 shotN-K.png
        $pids = @(@($proc) + @(Get-TestInstances) | ForEach-Object { [uint32]$_.Id })
        $extra = New-Object System.Collections.ArrayList
        [W32]::EnumWindows({ param($h, $l)
            $wp = [uint32]0; [W32]::GetWindowThreadProcessId($h, [ref]$wp) | Out-Null
            if ($h -ne $script:main -and $pids -contains $wp -and [W32]::IsWindowVisible($h)) { [void]$extra.Add($h) }
            return $true }, [IntPtr]::Zero) | Out-Null
        $k = 0
        foreach ($h in $extra) {
            $er = New-Object W32+RECT
            [W32]::GetWindowRect($h, [ref]$er) | Out-Null
            $ew = $er.R - $er.L; $eh = $er.B - $er.T
            if ($ew -lt 40 -or $eh -lt 20) { continue }
            $k++
            $eb = New-Object System.Drawing.Bitmap $ew, $eh
            $eg = [System.Drawing.Graphics]::FromImage($eb)
            $ehdc = $eg.GetHdc(); [W32]::PrintWindow($h, $ehdc, 2) | Out-Null; $eg.ReleaseHdc($ehdc)
            $efile = Join-Path $Out ("shot{0}-{1}.png" -f $i, $k)
            $eb.Save($efile, [System.Drawing.Imaging.ImageFormat]::Png)
            $eg.Dispose(); $eb.Dispose()
            Write-Output "SHOT $i-$k OK extra window ${ew}x${eh} at ($($er.L),$($er.T)) $efile"
        }
    }
    $fgAfter = [W32]::GetForegroundWindow()
    Write-Output ("FOCUS " + $(if ($fgAfter -eq $fgBefore) { 'unchanged' } else { 'CHANGED (test window may have taken keyboard focus)' }))
}
finally {
    Get-TestInstances | Stop-Process -Force -ErrorAction SilentlyContinue
    Write-Output "CLEANUP test instance stopped"
}
