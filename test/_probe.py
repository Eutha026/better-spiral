# -*- coding: utf-8 -*-
"""跑一段探针脚本：把 test/_out/reltest.html 的 <script src> 换成内联探针，headless Edge 取 #out 文本。

用法：python test/_probe.py body.js      （body.js 里用 out(...) 追加行）
"""
import re
import subprocess
import sys
import pathlib

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

body = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
src = (ROOT / "test" / "_out" / "reltest.html").read_text(encoding="utf-8")
tpl = """(function(){
  var L=[];function out(s){L.push(s);}
  function flush(){var el=document.getElementById('out');if(el)el.textContent='@@'+L.join('\\n')+'@@';}
  window.onerror=function(m,s,l){out('ERR '+m+' @'+l);flush();};
  function run(){
    try{ %BODY% }catch(e){ out('EXC '+(e&&e.message||e)); }
    flush();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  setTimeout(run, 400);
  setTimeout(flush, 2600);
})();"""
inline = tpl.replace("%BODY%", body)
html = src.replace("</body>", "<script>" + inline + "</script>\n</body>", 1)
out = ROOT / "test" / "_out" / "probe_run.html"
out.write_text(html, encoding="utf-8")

cmd = [EDGE, "--headless=new", "--disable-gpu", "--window-size=1280,900",
       "--virtual-time-budget=12000", "--dump-dom", out.as_uri()]
dom = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace").stdout
outer = re.search(r'<pre id="out"[^>]*>(.*?)</pre>', dom, re.S)
txt = outer.group(1) if outer else ""
m = re.search(r"@@(.*?)@@", txt, re.S)
print(m.group(1) if m else ("NO @@ OUTPUT\nOUT_RAW=" + txt[:600] + "\nDOM_HEAD=" + dom[:300]))
