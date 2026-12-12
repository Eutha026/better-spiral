# 重新打开 Illustrator 并载入测试文档（大开工收尾）
$ErrorActionPreference = 'Continue'
$root = 'D:\deepseek harness\GongZuoQv\BetterSpiral'
Add-Type -TypeDefinition (Get-Content -Raw (Join-Path $root 'tools\_dlgkey.cs'))

$ai = Get-Process Illustrator -ErrorAction SilentlyContinue
if ($ai) {
  Write-Output "closing Ai pid $($ai.Id)"
  $null = $ai.CloseMainWindow()
  for ($i = 1; $i -le 14; $i++) {
    Start-Sleep -Milliseconds 900
    if (-not (Get-Process Illustrator -ErrorAction SilentlyContinue)) { Write-Output "closed at $($i)x0.9s"; break }
    $d = [W2]::FindDlg()
    if ($d -ne [IntPtr]::Zero) {
      $null = [W2]::PressEnter($d)
      Write-Output "ENTER -> save dialog at $($i)x0.9s"
    }
  }
}

if (Get-Process Illustrator -ErrorAction SilentlyContinue) {
  Write-Output "STILL RUNNING - not killing (report to user)"
} else {
  Start-Process 'C:\Users\yanzh\Desktop\DSH-Ai插件测试区.ai'
  Start-Sleep -Seconds 28
  $p = Get-Process Illustrator -ErrorAction SilentlyContinue
  if ($p) { Write-Output ("reopened PID " + $p.Id + " | " + $p.MainWindowTitle) } else { Write-Output "reopen FAILED" }
}
