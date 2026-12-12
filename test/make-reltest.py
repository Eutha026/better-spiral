# -*- coding: utf-8 -*-
"""把 index.html 改造成离线断言页。
   file:// 下跨源脚本的错误会被 Chrome 涂成 "Script error."，拿不到行号，
   所以这里把两个脚本**内联**进页面（同源），错误才带消息和行号。"""
import pathlib, re, shutil

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
OUT = ROOT / "test" / "_out"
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

OVERLAY = '''<pre id="out" style="position:fixed;left:0;top:0;width:100%;height:100%;margin:0;padding:14px;background:#141414;color:#dcdcdc;font:13px/1.5 Consolas,monospace;white-space:pre;overflow:auto;z-index:99999">跑测试中…</pre>
<script src="reltest.js"></script>
</body>'''
t = t.replace("</body>", OVERLAY)
(OUT / "reltest.html").write_text(t, encoding="utf-8")

shutil.copyfile(ROOT / "test" / "reltest.js", OUT / "reltest.js")
print("WROTE reltest.html + reltest.js")
