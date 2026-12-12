# -*- coding: utf-8 -*-
"""给 make-demo.py 加两张「钉的性质」演示页。"""
import pathlib, sys

P = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\make-demo.py")
t = P.read_text(encoding="utf-8")
old = '''    "demo-adjust.html": "demo&family=arch&turns=3&arms=3&pin=tag&adjust=1",
}'''
new = '''    "demo-adjust.html": "demo&family=arch&turns=3&arms=3&pin=tag&adjust=1",
    "demo-pinrel.html": "demo&family=arch&turns=3&arms=3&pin=mid",
    "demo-pinabs.html": "demo&family=arch&turns=3&arms=3&pin=mid&autoclick=abs",
}'''
if t.count(old) != 1:
    print("FAIL hits=%d" % t.count(old)); sys.exit(1)
P.write_text(t.replace(old, new, 1), encoding="utf-8")
print("ok  DEMOS += pinrel/pinabs")
