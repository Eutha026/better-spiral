# -*- coding: utf-8 -*-
"""修掉 loadDoc 里残留的 CS（旧 CSInterface 方案遗留）：浏览器/未开文档时会抛 ReferenceError。"""
import sys, pathlib

JS = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = JS.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")
old = "      $('stage-foot').textContent = CS ? '未连接 Illustrator · 预览可用' : '浏览器预览（无 Illustrator）';"
new = "      $('stage-foot').textContent = cep ? '未连接 Illustrator · 预览可用' : '浏览器预览（无 Illustrator）';"
n = t.count(old)
if n != 1:
    print("FAIL hits=%d" % n); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
JS.write_bytes(t.encode("utf-8"))
print("ok  CS -> cep")
