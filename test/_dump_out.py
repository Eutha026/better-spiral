# -*- coding: utf-8 -*-
"""从某个已内联页面里读 id=out 的文本（调试用）。用法：python test/_dump_out.py 页面路径"""
import pathlib, re, subprocess, sys

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
p = pathlib.Path(sys.argv[1]).resolve()
out = subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--window-size=1280,900",
                      "--virtual-time-budget=25000", "--dump-dom", p.as_uri()],
                     capture_output=True, timeout=240)
dom = out.stdout.decode("utf-8", "replace")
m = re.search(r'id="out"[^>]*>(.*?)</pre>', dom, re.S)
txt = m.group(1) if m else dom[:3000]
print(re.sub(r"<[^>]+>", "", txt))
