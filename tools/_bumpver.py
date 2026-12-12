# -*- coding: utf-8 -*-
"""把版本号升到 argv[1]：index.html 三处 ?v= + js/main.js 的 VER，改完逐处校验。"""
import pathlib
import re
import sys

new = sys.argv[1]
root = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")

idx = root / "index.html"
s = idx.read_text(encoding="utf-8")
old = re.search(r"\?v=([0-9.]+)", s).group(1)
s2 = re.sub(r"\?v=[0-9.]+", "?v=" + new, s)
idx.write_text(s2, encoding="utf-8")

mj = root / "js" / "main.js"
m = mj.read_text(encoding="utf-8")
mo = re.search(r"var VER = '([0-9.]+)'", m)
if not mo:
    sys.exit("VER not found")
m2 = m.replace("var VER = '" + mo.group(1) + "'", "var VER = '" + new + "'", 1)
mj.write_text(m2, encoding="utf-8")

chk = idx.read_text(encoding="utf-8")
print("index ?v=" + new + " count=" + str(chk.count("?v=" + new)))
print("VER " + old + " -> " + new + " ok=" + str("var VER = '" + new + "'" in mj.read_text(encoding="utf-8")))
