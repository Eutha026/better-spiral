# -*- coding: utf-8 -*-
"""把 d2s/s2d 也挂到 __bs，离线断言页才能模拟真实鼠标事件来验证手势。"""
import sys, pathlib

JS = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = JS.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")
old = """  pinFromRel: pinFromRel, pinToRel: pinToRel, syncPin: syncPin, setPinAt: setPinAt,
  setPinKind: setPinKind };"""
new = """  pinFromRel: pinFromRel, pinToRel: pinToRel, syncPin: syncPin, setPinAt: setPinAt,
  setPinKind: setPinKind, d2s: d2s, s2d: s2d, centerHit: centerHit };"""
n = t.count(old)
if n != 1:
    print("FAIL hits=%d" % n); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
JS.write_bytes(t.encode("utf-8"))
print("ok  __bs += d2s/s2d/centerHit")
