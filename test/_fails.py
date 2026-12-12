# -*- coding: utf-8 -*-
"""打印 reltest 页面里所有含 FAIL 的行（断言脚本自带的失败说明）。"""
import re
import subprocess
import pathlib

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
uri = (ROOT / "test" / "_out" / "reltest.html").as_uri()
dom = subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--window-size=1280,900",
                      "--virtual-time-budget=25000", "--dump-dom", uri],
                     capture_output=True, text=True, encoding="utf-8", errors="replace").stdout
m = re.search(r'<pre id="out"[^>]*>(.*?)</pre>', dom, re.S)
txt = m.group(1) if m else ""
lines = [l for l in txt.splitlines() if "FAIL" in l or "ALL PASS" in l]
print("\n".join(lines[:20]) if lines else ("NO PRE\n" + dom[:400]))
