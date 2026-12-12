# -*- coding: utf-8 -*-
"""跑不变量模糊测试。用法：python test/run-fuzz.py [标签]
生成 test/_out/fuzz.html（内联 main.js + fuzz.js），把 @@FUZZ@@…@@END@@ 存到 test/_out/fuzz-<标签>.json。"""
import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
OUT = ROOT / "test" / "_out"
OUT.mkdir(parents=True, exist_ok=True)
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

t = (ROOT / "index.html").read_text(encoding="utf-8").replace('href="css/', 'href="../../css/')


def inline(m):
    src = m.group(1).split("?")[0].replace("../../", "")
    body = (ROOT / src).read_text(encoding="utf-8")
    return "<script>\n/* %s */\n%s\n</script>" % (src, body)


t = re.sub(r'<script src="((?:\.\./\.\./)*(?:src|js)/[^"]+)"></script>', inline, t)
t = t.replace("</body>", '<pre id="out" style="position:fixed;inset:0;background:#141414;color:#ddd;'
                         'font:12px/1.45 Consolas;white-space:pre-wrap;overflow:auto;z-index:9999;margin:0;padding:10px">…</pre>\n'
                         '<script src="fuzz.js"></script>\n</body>')
(OUT / "fuzz.html").write_text(t, encoding="utf-8")
(OUT / "fuzz.js").write_text((ROOT / "test" / "fuzz.js").read_text(encoding="utf-8"), encoding="utf-8")

tag = sys.argv[1] if len(sys.argv) > 1 else "run"
dom = subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--window-size=1280,900",
                      "--virtual-time-budget=60000", "--dump-dom", (OUT / "fuzz.html").as_uri()],
                     capture_output=True, timeout=300).stdout.decode("utf-8", "replace")
m = re.search(r"@@FUZZ@@(.*?)@@END@@", dom, re.S)
if not m:
    pre = re.search(r'id="out"[^>]*>(.*?)</pre>', dom, re.S)
    raise SystemExit("没拿到模糊测试结果：\n" + (re.sub(r"<[^>]+>", "", pre.group(1))[:1500] if pre else dom[:1500]))
res = json.loads(m.group(1))
p = OUT / ("fuzz-%s.json" % tag)
p.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
print("WROTE", p.name)
print("seeds:", [d["seed"] for d in res["done"]], "ms:", res["ms"])
print("fails:", len(res["fails"]))
seen = set()
for f in res["fails"]:
    key = (f["inv"], json.dumps(f.get("detail", {}), sort_keys=True)[:120])
    if key in seen:
        continue
    seen.add(key)
    print(" -", f["inv"], "| seed", f.get("seed"), "|", json.dumps(f.get("detail", {}), ensure_ascii=False)[:220])
