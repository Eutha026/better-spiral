# -*- coding: utf-8 -*-
"""生成金读数页 test/_out/golden.html（与 reltest.html 同样的内联方式，保证 file:// 下错误可读）。"""
import pathlib, re, shutil

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
OUT = ROOT / "test" / "_out"
OUT.mkdir(parents=True, exist_ok=True)
t = (ROOT / "index.html").read_text(encoding="utf-8")
t = t.replace('href="css/', 'href="../../css/')


def inline(m):
    src = m.group(1)
    name = src.split("?")[0].replace("../../", "")
    body = (ROOT / name).read_text(encoding="utf-8")
    assert "</script" not in body.lower(), name
    return "<script>\n/* ==== inlined %s ==== */\n%s\n</script>" % (name, body)


t, n = re.subn(r'<script src="((?:\.\./\.\./)*(?:src|js)/[^"]+)"></script>', inline, t)
print("inlined scripts:", n)

EARLY = '''<script>window.__errs=[];window.addEventListener('error',function(e){
  window.__errs.push(String(e.message)+' @ '+(e.filename||'?')+':'+(e.lineno||0));
},true);</script>'''
t = t.replace("<head>", "<head>\n" + EARLY, 1)

OVERLAY = '''<pre id="out" style="position:fixed;left:0;top:0;width:100%;height:100%;margin:0;padding:14px;background:#141414;color:#dcdcdc;font:13px/1.5 Consolas,monospace;white-space:pre;overflow:auto;z-index:99999">跑金读数中…</pre>
<script src="golden.js"></script>
</body>'''
t = t.replace("</body>", OVERLAY)
(OUT / "golden.html").write_text(t, encoding="utf-8")
shutil.copyfile(ROOT / "test" / "golden.js", OUT / "golden.js")
print("WROTE golden.html + golden.js")
