# -*- coding: utf-8 -*-
"""约束钉=无 时把「钉 [相对][绝对]」整行藏起来（没钉就没有性质可选）。"""
import pathlib, sys

JS = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = JS.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")

old = "  setPills($('seg-pinkind'), st.pinKind);"
new = ("  setPills($('seg-pinkind'), st.pinKind);\n"
       "  var pkRow = $('seg-pinkind') && $('seg-pinkind').parentNode;\n"
       "  if (pkRow) pkRow.hidden = (st.pinMode === 'none');")
n = t.count(old)
if n != 1:
    print("FAIL hits=%d" % n); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
JS.write_bytes(t.encode("utf-8"))
print("ok  无钉时隐藏性质行")
