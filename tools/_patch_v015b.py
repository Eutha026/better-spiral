# -*- coding: utf-8 -*-
import pathlib, sys
p = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = p.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")
pairs = [
 ("  $('applyChk').textContent = 'JS 0.1.14 已加载 · Ctrl+Enter 应用 · Ctrl+R 刷新选区';",
  "  $('applyChk').textContent = 'JS 0.1.15 已加载 · Ctrl+Enter 应用 · Ctrl+R 刷新选区';"),
 ("} catch (eMark) {}\ndocument.addEventListener('keydown', function (e) {\n  if (!e) return;",
  "} catch (eMark) {}\npurgeOldPresets();  // 旧预设（含已撤掉的 mid/end 模式）一次性清空，留痕在临时目录日志\ndocument.addEventListener('keydown', function (e) {\n  if (!e) return;"),
]
for old, new in pairs:
    n = t.count(old)
    if n != 1:
        print("FAIL hits=%d\n%s" % (n, old[:120])); sys.exit(1)
    t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
p.write_bytes(t.encode("utf-8"))
print("ok boot patch")
