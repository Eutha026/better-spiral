"""生成一个只管一件事的探针页：真按一次 mousedown 并按住 400ms，看长按有没有进多钉。

跑法：
  python BetterSpiral/test/make-holdtest.py
  msedge --headless=new --virtual-time-budget=4000 --dump-dom file:///.../holdtest.html
结果写在 <pre id="out"> 里。
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "test" / "_out"

html = (ROOT / "index.html").read_text(encoding="utf-8")
html = html.replace('href="../css/', 'href="../../css/')  # 样式不内联，只把路径改到 _out 的上两级

def inline(m):
    src = m.group(1).split("?")[0]
    p = (ROOT / src).resolve()   # script 路径是相对 index.html 的，不是相对 _out
    txt = p.read_text(encoding="utf-8")
    return "<script>\n" + txt + "\n</script>"

html = re.sub(r'<script src="([^"]+)"></script>', inline, html)

probe = r"""
<script>
window.__log = [];
function L(s) { window.__log.push(s); }
window.addEventListener('error', function (e) { L('ERR ' + e.message + ' @' + e.filename + ':' + e.lineno); });
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    try {
      var bs = window.__bs;
      if (!bs) { document.getElementById('out').textContent = 'NO __bs'; return; }
      var st = bs.st;
      // 造一个确定的状态：有螺线、有钉、非调节态
      st.center = { x: 0, y: 0 }; st.rEnd = 200; st.thetaV = 0;
      st.arms = 3; st.pins = []; st.multi = false; st.pinIdx = 0;
      st.pinMode = 'tag'; st.pinKind = 'rel'; st.pinRel = { rRatio: 0.8, angDeg: 0 };
      st.cutFrac = 0.2; st.c2Rel = { k: 1 / 3, ang: 0 }; st.c2 = { k: 1 / 3, ang: 0 };
      st.c2Abs = null; st.adjust = false;
      bs.syncPin(); bs.draw();
      out.push('pin=' + JSON.stringify(bs.pinDocPt(0)));
      out.push('multi0=' + st.multi + ' adjust0=' + st.adjust);

      var cv = document.getElementById('cv');
      var rc = cv.getBoundingClientRect();
      var p = bs.pinDocPt(0);
      var q = bs.d2s(p.x, p.y);
      var cx = Math.round(rc.left + q.x), cy = Math.round(rc.top + q.y);
      cv.dispatchEvent(new MouseEvent('mousedown', { clientX: cx, clientY: cy, button: 0, bubbles: true }));
      out.push('holdPending=' + bs.holdPending() + ' dragMode=' + bs.dragMode());
      setTimeout(function () {
        out.push('after400: multi=' + st.multi + ' adjust=' + st.adjust + ' holdPending=' + bs.holdPending());
        var row = document.getElementById('row-arms');
        out.push('row-arms hidden=' + (row ? row.hidden : 'NO-ROW'));
        out.push('pininfo=' + (document.getElementById('lb-pininfo') || {}).textContent);
        out.push('trace=' + (document.getElementById('lastkey') || {}).textContent);
        out.push('row-pinlist hidden=' + (document.getElementById('row-pinlist') || {hidden:'NO-ROW'}).hidden);
        window.dispatchEvent(new MouseEvent('mouseup', { clientX: cx, clientY: cy, button: 0, bubbles: true }));
        out.push('afterUp: drag=' + bs.dragMode());
        document.getElementById('out').textContent = out.concat(window.__log).join('\n');
      }, 400);
    } catch (e) {
      document.getElementById('out').textContent = 'THREW ' + e.message + '\n' + e.stack + '\n' + out.join('\n');
    }
  }, 300);
});
</script>
"""

html = html.replace("</head>", '<meta charset="utf-8"><style>#out{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9999;background:#111;color:#0f0;font:12px/1.5 monospace;padding:12px;white-space:pre;overflow:auto}</style></head>')
html = html.replace("</body>", '<pre id="out">(pending)</pre>' + probe + "</body>")

OUT.mkdir(parents=True, exist_ok=True)
(OUT / "holdtest.html").write_text(html, encoding="utf-8")
print("wrote", OUT / "holdtest.html")
