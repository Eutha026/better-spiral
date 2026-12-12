# -*- coding: utf-8 -*-
"""0.1.27：画板随刷新更新 + ⤢/自动 fit 的目标改成「画板 ∪ 参考 ∪ 螺线」+ 画布底色对齐 BR。"""
import sys, pathlib

BS = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
M = BS / "js" / "main.js"
X = BS / "jsx" / "host.jsx"
C = BS / "css" / "main.css"
H = BS / "index.html"


def load(p):
    raw = p.read_bytes()
    return raw.decode("utf-8").replace("\r\n", "\n"), (b"\r\n" in raw)


def save(p, t, crlf):
    if crlf: t = t.replace("\n", "\r\n")
    p.write_bytes(t.encode("utf-8"))


def rep(t, old, new, n=1):
    got = t.count(old)
    if got != n:
        print("FAIL hits=%d for %r" % (got, old[:70])); sys.exit(1)
    return t.replace(old, new, n)


# ---------- 1) host.jsx：geom 带回画板
t, crlf = load(X)
t = rep(t,
    "    return J({ ok: true, items: items, bounds: uni, paths: np, anchors: na, sel: sel.length });",
    """    var abIdx = 0, abArr = doc.artboards[0].artboardRect;
    try {
      abIdx = doc.artboards.getActiveArtboardIndex();
      abArr = doc.artboards[abIdx].artboardRect;
    } catch (eAb) { abIdx = 0; abArr = doc.artboards[0].artboardRect; }
    return J({ ok: true, items: items, bounds: uni, paths: np, anchors: na, sel: sel.length,
               ab: [abArr[0], abArr[1], abArr[2], abArr[3]], abIndex: abIdx, abCount: doc.artboards.length });""")
save(X, t, crlf)

# ---------- 2) main.js
t, crlf = load(M)

# 2a) fitView：并上画板，且防退化尺寸
t = rep(t, """function fitView() {
  var bb = bboxOf(refPtsForFit().concat(spiralPtsForFit()));
  if (!bb) { view.zoom = 1; view.panX = 0; view.panY = 0; draw(); return; }""",
"""function fitView() {
  // fit 的目标 = 画板 ∪ 参考 ∪ 螺线：任何时候都不把正在看的东西挤出视野
  var pts = [{ x: AB.left, y: AB.top }, { x: AB.right, y: AB.bottom }]
    .concat(refPtsForFit()).concat(spiralPtsForFit());
  var bb = bboxOf(pts);
  if (!bb) { view.zoom = 1; view.panX = 0; view.panY = 0; draw(); return; }
  // 退化包围盒（单点/细线）补到最小 20pt，免得 scale 爆掉
  if (bb.r - bb.l < 20) { var cx0 = (bb.l + bb.r) / 2; bb.l = cx0 - 10; bb.r = cx0 + 10; }
  if (bb.b - bb.t < 20) { var cy0 = (bb.t + bb.b) / 2; bb.t = cy0 - 10; bb.b = cy0 + 10; }""")

# 2b) 刷新选区：先吃回画板再 fit
t = rep(t, """    st.ref = d; st.refOn = true; buildSnap(); refInfo();
    fitView();                       // 刷新完自动框一次（参考 ∪ 螺线）""",
"""    if (d.ab && d.ab.length === 4) {           // 画板跟着刷新走：映射基准和边框必须同源
      AB = {
        left: Math.min(d.ab[0], d.ab[2]), top: Math.min(d.ab[1], d.ab[3]),
        right: Math.max(d.ab[0], d.ab[2]), bottom: Math.max(d.ab[1], d.ab[3])
      };
    }
    st.ref = d; st.refOn = true; buildSnap(); refInfo();
    layout();
    fitView();                       // 刷新完自动框一次（画板 ∪ 参考 ∪ 螺线）""")

# 2c) 版本
t = rep(t, "var VER = '0.1.26';", "var VER = '0.1.27';")
save(M, t, crlf)

# ---------- 3) CSS：画布底色对齐更好的旋转
t, crlf = load(C)
t = rep(t, ".stage{flex:1 1 0;position:relative;background:var(--bg);min-width:0;overflow:hidden}",
           ".stage{flex:1 1 0;position:relative;background:#1b1b1b;min-width:0;overflow:hidden}")
save(C, t, crlf)

# ---------- 4) 版本参数
h = H.read_text(encoding="utf-8")
n = h.count("?v=0.1.26")
if n != 3:
    print("FAIL html hits=%d" % n); sys.exit(1)
H.write_text(h.replace("?v=0.1.26", "?v=0.1.27"), encoding="utf-8")
print("ok 0.1.27")
