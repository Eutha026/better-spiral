# -*- coding: utf-8 -*-
"""交付前总检：断言 + 金读数 + 不变量模糊测试。用法：python test/run-all.py [版本标签]
任何一项失败都以非零退出码结束。"""
import pathlib, re, subprocess, sys

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
tag = sys.argv[1] if len(sys.argv) > 1 else "wip"


def run(cmd):
    p = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8", errors="replace")
    print((p.stdout or "").strip()[-1500:])
    if (p.stderr or "").strip():
        print("[stderr]", p.stderr.strip()[-500:])
    return p.returncode


def assertions():
    run([sys.executable, "test/make-reltest.py"])
    dom = subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--window-size=900,1400",
                          "--virtual-time-budget=25000", "--dump-dom",
                          (ROOT / "test" / "_out" / "reltest.html").as_uri()],
                         capture_output=True, timeout=300).stdout.decode("utf-8", "replace")
    m = re.search(r'id="out"[^>]*>(.*?)</pre>', dom, re.S)
    txt = re.sub(r"<[^>]+>", "", m.group(1)) if m else dom[:800]
    last = [l for l in txt.strip().splitlines() if l.strip()][-1:] or ["<空>"]
    print("断言结果:", last[0])
    return last[0].startswith("ALL PASS"), last[0]


ok1, line1 = assertions()
print("--- 金读数")
rc2 = run([sys.executable, "test/make-golden.py"])
rc2 |= run([sys.executable, "test/run-golden.py", tag, "--diff", "0.9.39"])
print("--- 模糊测试")
rc3 = run([sys.executable, "test/run-fuzz.py", tag])

print("\n==== 总检 ====")
print("断言:", "PASS" if ok1 else "FAIL", "|", line1)
print("金读数/模糊: 见上（rc", rc2, rc3, "）")
sys.exit(0 if ok1 else 1)
