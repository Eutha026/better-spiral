# -*- coding: utf-8 -*-
"""打印 window.__bs 与 ops 的可用键（用当前仓库 main.js）。用法：python test/probe-keys.py"""
import pathlib, re, subprocess

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
OUT = ROOT / "test" / "_out"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

t = (ROOT / "index.html").read_text(encoding="utf-8").replace('href="css/', 'href="../../css/')


def inline(m):
    src = m.group(1).split("?")[0].replace("../../", "")
    body = (ROOT / src).read_text(encoding="utf-8")
    return "<script>\n/* %s */\n%s\n</script>" % (src, body)


t = re.sub(r'<script src="((?:\.\./\.\./)*(?:src|js)/[^"]+)"></script>', inline, t)
PROBE = '''<pre id="out" style="position:fixed;inset:0;background:#141414;color:#ddd;font:12px/1.45 Consolas;white-space:pre-wrap;overflow:auto;z-index:9999;margin:0;padding:10px">…</pre>
<script>
setTimeout(function () {
  var b = window.__bs || {}, o = null;
  if (b.ops) o = b.ops;
  if (!o) { var cands = Object.keys(window).filter(function (k) { try { return window[k] && typeof window[k] === 'object' && typeof window[k].dropPin === 'function'; } catch (e) { return false; } }); if (cands.length) o = window[cands[0]]; }
  document.getElementById('out').textContent =
    'BS=' + JSON.stringify(Object.keys(b).sort()) + '\\nOPS=' + JSON.stringify(o ? Object.keys(o).sort() : null);
}, 1500);
</script>
</body>'''
t = t.replace("</body>", PROBE)
p = OUT / "probe_keys2.html"
p.write_text(t, encoding="utf-8")
dom = subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--window-size=900,700",
                      "--virtual-time-budget=20000", "--dump-dom", p.as_uri()],
                     capture_output=True, timeout=180).stdout.decode("utf-8", "replace")
m = re.search(r'id="out"[^>]*>(.*?)</pre>', dom, re.S)
print(re.sub(r"<[^>]+>", "", m.group(1)) if m else dom[:1500])
