# -*- coding: utf-8 -*-
"""测试口径修正：Chrome 的 MouseEvent.clientX/clientY 是整数（会被取整），
   所以模拟点击前先把坐标 round 到整数，期望值也用同一个整数算，才谈得上 0.01pt 的容差。"""
import pathlib, sys

P = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\_out\reltest.js")
t = P.read_text(encoding="utf-8")

def sub(t, old, new, tag):
    n = t.count(old)
    if n != 1: print("FAIL %s hits=%d" % (tag, n)); sys.exit(1)
    print("ok  ", tag)
    return t.replace(old, new, 1)

t = sub(t,
"  var pe = at(st.center.x + 160, st.center.y + 60);",
"""  var pe = at(st.center.x + 160, st.center.y + 60);
  pe = { x: Math.round(pe.x), y: Math.round(pe.y) };""",
"round pe")

t = sub(t,
"  var p2 = at(st.center.x + 160, st.center.y + 60);",
"""  var p2 = at(st.center.x + 160, st.center.y + 60);
  p2 = { x: Math.round(p2.x), y: Math.round(p2.y) };""",
"round p2")

t = sub(t,
"""  ok('拖其他位置 = 调半径与朝向', Math.abs(st.rEnd - d2(want, st.center)) < 0.5,
    'rEnd=' + st.rEnd.toFixed(2));""",
"""  ok('拖其他位置 = 调半径与朝向', Math.abs(st.rEnd - d2(want, st.center)) < 0.01,
    'rEnd=' + st.rEnd.toFixed(3) + ' / 期望 ' + d2(want, st.center).toFixed(3));""",
"tighten tol")

P.write_text(t, encoding="utf-8")
print("WROTE reltest.js")
