# -*- coding: utf-8 -*-
import pathlib, re
root = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
p = root/"js"/"main.js"
s = p.read_text(encoding="utf-8")
n0 = len(s)

old1 = "  if (!TAN_TICK) return;"
new1 = "  if (!TAN_TICK || DEVL < 2) return;   /* 0.99.1: 切线量尺只在全量调试层(DEVL=2)出现 */"
assert s.count(old1) == 1, ("old1", s.count(old1))
s = s.replace(old1, new1)

m = re.search(r"toast\('脱钉点 '.*?4000\);", s, re.S)
assert m, "toast not found"
s = s[:m.start()] + "toast('脱钉点已更新 · 共试 ' + r.rows.length + ' 处', 2600);" + s[m.end():]

assert s.count("var VER = '0.99.0';") == 1
s = s.replace("var VER = '0.99.0';", "var VER = '0.99.1';")
p.write_text(s, encoding="utf-8")

idx = root/"index.html"; t = idx.read_text(encoding="utf-8")
assert t.count("?v=0.99.0") == 3, t.count("?v=0.99.0")
idx.write_text(t.replace("?v=0.99.0", "?v=0.99.1"), encoding="utf-8")

mf = root/"CSXS"/"manifest.xml"; u = mf.read_text(encoding="utf-8")
assert u.count('0.99.0') == 2
mf.write_text(u.replace("0.99.0", "0.99.1"), encoding="utf-8")
print("patched ok", n0, "->", len(s))
