import pathlib, re, subprocess
page = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\_out\reltest.html")
edge = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
r = subprocess.run([edge,"--headless=new","--disable-gpu","--window-size=900,1400",
                    "--virtual-time-budget=25000","--dump-dom",page.as_uri()],
                   capture_output=True, text=True, encoding="utf-8", errors="replace")
dom = r.stdout or ""
m = re.search(r'<pre id="out"[^>]*>(.*?)</pre>', dom, re.S)
txt = re.sub(r"<[^>]+>", "", m.group(1)) if m else ""
lines = [l for l in txt.split("\n") if l.strip()]
fails = [l for l in lines if l.startswith("FAIL")]
print("rc", r.returncode, "dom", len(dom), "lines", len(lines))
print("FAILS:", len(fails))
for l in fails[:6]: print(" ", l[:160])
print("TAIL:", lines[-1][:160] if lines else "(none)")
