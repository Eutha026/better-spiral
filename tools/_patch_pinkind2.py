# -*- coding: utf-8 -*-
"""补两处：落钉的兜底、以及把新函数挂到 window.__bs 供离线断言用。"""
import sys, pathlib

JS = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = JS.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")

def sub(t, old, new, tag):
    n = t.count(old)
    if n != 1: print("FAIL %s hits=%d" % (tag, n)); sys.exit(1)
    print("ok   %s" % tag)
    return t.replace(old, new, 1)

t = sub(t,
"""function setPinAt(P) {
  if (!P) return;
  st.pendingPin = null;""",
"""function setPinAt(P) {
  if (!P) return;
  st.pendingPin = null;
  if (!st.center || !st.rEnd) { st.pin = { x: P.x, y: P.y }; return; }""",
"setPinAt guard")

t = sub(t,
"window.__bs = { st: st, draw: draw, syncUI: syncUI, solve: S.solve, makeOpt: makeOpt };",
"""window.__bs = { st: st, draw: draw, syncUI: syncUI, solve: S.solve, makeOpt: makeOpt,
  pinFromRel: pinFromRel, pinToRel: pinToRel, syncPin: syncPin, setPinAt: setPinAt,
  setPinKind: setPinKind };""",
"__bs exports")

if crlf: t = t.replace("\n", "\r\n")
JS.write_bytes(t.encode("utf-8"))
print("WROTE", JS.name)
