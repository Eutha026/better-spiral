# 更好的螺旋 · Illustrator CEP 面板安装器
# 用法:
#   powershell -ExecutionPolicy Bypass -File .\install.ps1            # 安装
#   powershell -ExecutionPolicy Bypass -File .\install.ps1 -DryRun    # 只看计划
#   powershell -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall # 卸载
[CmdletBinding()]
param(
    [string]$Target = "",
    [switch]$DryRun,
    [switch]$Uninstall,
    [switch]$SkipAiCheck
)

$ErrorActionPreference = "Stop"
$ExtId = "com.eutha.betterspiral"
$ExtName = "更好的螺旋"
$MinMajor = 24        # Illustrator 2020 = v24（2025 = v29）
$Src = Join-Path $PSScriptRoot "extension"

if (-not $Target) {
    $Target = Join-Path $env:APPDATA ("Adobe\CEP\extensions\" + $ExtId)
}

function Say([string]$m) { Write-Host $m }
function Fail([string]$m) { Write-Host ("× " + $m) -ForegroundColor Red; exit 1 }
function Ok([string]$m) { Write-Host ("√ " + $m) -ForegroundColor Green }

function Get-HostAppVersion {
    $exe = $null
    foreach ($k in @(
        "HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\Illustrator.exe",
        "HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\Illustrator.exe"
    )) {
        try {
            $v = (Get-ItemProperty -Path $k -ErrorAction Stop).'(default)'
            if ($v -and (Test-Path $v)) { $exe = $v; break }
        } catch { }
    }
    if (-not $exe) {
        $cand = Get-ChildItem -Path "C:\Program Files\Adobe" -Directory -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -like "Adobe Illustrator*" } |
                Sort-Object Name -Descending |
                ForEach-Object { Join-Path $_.FullName "Support Files\Contents\Windows\Illustrator.exe" } |
                Where-Object { Test-Path $_ }
        if ($cand) { $exe = @($cand)[0] }
    }
    if (-not $exe) { return $null }
    try {
        $ver = (Get-Item $exe).VersionInfo.FileVersion
        $major = [int]($ver.Split('.')[0])
        # 个别版本会报年份式版本号（2024.1.0），统一换算成主版本号（28）
        if ($major -gt 100) { $major = $major - 1996 }
        return [pscustomobject]@{ Path = $exe; Version = $ver; Major = $major }
    } catch { return $null }
}

Say ("=" * 58)
Say ("更好的螺旋 · 安装程序")
Say ("=" * 58)

if ($Uninstall) {
    if (Test-Path $Target) {
        $mf = Join-Path $Target "CSXS\manifest.xml"
        if ((Test-Path $mf) -and -not (Select-String -Path $mf -Pattern $ExtId -Quiet)) {
            Fail ("目标目录里的 manifest 不是本扩展，已中止：" + $Target)
        }
        if ($DryRun) { Say ("将删除：" + $Target); exit 0 }
        Remove-Item -LiteralPath $Target -Recurse -Force
        Ok ("已删除 " + $Target)
        Say "注册表里的 CSXS.*\PlayerDebugMode 保留不动（对本机其它扩展同样有效）。"
        Say "重启 Illustrator 后扩展即消失。"
        exit 0
    }
    Ok "目录本来就不存在，无需卸载。"
    exit 0
}

if (-not (Test-Path $Src)) { Fail ("找不到 extension 目录：" + $Src + "（压缩包解压不完整？）") }

if (-not $SkipAiCheck) {
    $ai = Get-HostAppVersion
    if (-not $ai) {
        Fail ("没有检测到 Illustrator。请先安装 Illustrator 2020（v24）或更高版本再运行；跳过检查可加 -SkipAiCheck。")
    }
    if ($ai.Major -lt $MinMajor) {
        Fail ("检测到的 Illustrator 版本是 " + $ai.Version + "，低于要求的 v" + $MinMajor + "（Illustrator 2020）。请升级后再装。")
    }
    Ok ("Illustrator " + $ai.Version + "  " + $ai.Path)
}

Say ""
Say ("目标目录：" + $Target)
Say ("来源目录：" + $Src)

if ($DryRun) {
    Say ""
    Say "【DryRun】将执行："
    Say ("  1) 复制 extension\* → " + $Target)
    Say "  2) HKCU\Software\Adobe\CSXS.5 ~ CSXS.20 写入 PlayerDebugMode=1"
    Say "  3) 校验 CSXS\manifest.xml"
    Say "（没有实际写入任何文件或注册表）"
    exit 0
}

New-Item -ItemType Directory -Force -Path $Target | Out-Null
Copy-Item -Path (Join-Path $Src '*') -Destination $Target -Recurse -Force
Ok "文件已复制"

$fixed = 0
foreach ($v in 5..20) {
    $p = "HKCU:\Software\Adobe\CSXS.$v"
    if (-not (Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
    New-ItemProperty -Path $p -Name PlayerDebugMode -Value "1" -PropertyType String -Force | Out-Null
    $fixed++
}
Ok ("已写入 CEP 调试开关（CSXS.5 ~ CSXS.20，共 " + $fixed + " 个）")

$mf = Join-Path $Target "CSXS\manifest.xml"
if (-not (Test-Path $mf)) { Fail ("安装后没有找到 manifest：" + $mf) }
if (-not (Select-String -Path $mf -Pattern $ExtId -Quiet)) { Fail "manifest 内容与扩展 ID 不匹配，安装可能被截断。" }
Ok "manifest 校验通过"

Say ""
Say "装好了。请【完全退出】Illustrator（不是关窗口）再重新打开，"
Say "然后在菜单「窗口 > 扩展功能 > 更好的螺旋」里打开面板。"
exit 0
