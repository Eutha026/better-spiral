# -*- coding: utf-8 -*-
import pathlib
p = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\reltest.js")
s = p.read_text(encoding="utf-8")

old = "    var proto = CanvasRenderingContext2D.prototype;"
new = ("    /* 0.99.1：切线量尺只在全量调试层绘制，本块临时把 DEVL 推到 2 */\n"
       "    try { b.devCycle(); b.devCycle(); } catch (e0) {}\n"
       "    var proto = CanvasRenderingContext2D.prototype;")
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new)

old2 = "    ok('8.2 不再从脱轨点 E 起画', !atE);"
new2 = ("    ok('8.2 不再从脱轨点 E 起画', !atE);\n"
        "    try { b.devCycle(); } catch (e1) {}   /* 回到 DEVL=0 */")
assert s.count(old2) == 1, s.count(old2)
s = s.replace(old2, new2)
p.write_text(s, encoding="utf-8")
print("test patched")
