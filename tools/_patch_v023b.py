# -*- coding: utf-8 -*-
"""0.1.23 part2：吸附池（锚点切线 + 自身圆心）、预设还原、版本号。"""
import sys, pathlib

M = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")

def rep(old, new, tag):
    global t
    n = t.count(old)
    if n != 1:
        print("FAIL[%s] hits=%d :: %s" % (tag, n, old.split("\n")[0][:80])); sys.exit(1)
    t = t.replace(old, new, 1)

# ---- buildSnap：没有参考也要建池（自身圆心要能吸）；锚点带手柄
rep("""function buildSnap() {
  SNAP = null;
  var r = st.ref;
  if (!r || !r.items) return;
  var segs = [], anchors = [], centers = [];""",
"""function buildSnap() {
  SNAP = null;
  var r = st.ref;
  var items = (r && r.items) || [];
  var segs = [], anchors = [], centers = [];""", "buildSnap-head")

rep("  r.items.forEach(function (it) {\n    if (it.bounds) pushC(",
    "  items.forEach(function (it) {\n    if (it.bounds) pushC(", "buildSnap-items")

rep("      pts.forEach(function (q) { anchors.push({ x: q[0], y: q[1] }); });",
"""      pts.forEach(function (q) {
        // 手柄一起带上：吸附到锚点时要用它算切线（圆左右端点的切线就是竖直的）
        anchors.push({ x: q[0], y: q[1],
                       rx: q[4] || 0, ry: q[5] || 0, lx: q[2] || 0, ly: q[3] || 0 });
      });""", "buildSnap-anchors")

rep("""  SNAP = { segs: segs, anchors: anchors, centers: centers };
}""",
"""  // 螺线自己的圆心也进池（参考优先：同距时先到先得，参考先 push）
  if (st.center) centers.push({ x: st.center.x, y: st.center.y, self: true });
  SNAP = { segs: segs, anchors: anchors, centers: centers };
}""", "buildSnap-tail")

# ---- snapPt：锚点切线、圆心标签
rep("""  for (i = 0; i < SNAP.anchors.length; i++) {
    q = SNAP.anchors[i]; d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= tol && (!best || d < best.d)) best = { x: q.x, y: q.y, d: d, kind: '锚点', tangent: null };
  }""",
"""  for (i = 0; i < SNAP.anchors.length; i++) {
    q = SNAP.anchors[i]; d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= tol && (!best || d < best.d)) {
      // 锚点的切线用它自己的手柄算：出柄优先，否则入柄反向；都是零=尖角，交给弦兜底
      var tx = 0, ty = 0;
      if (q.rx * q.rx + q.ry * q.ry > 1e-12) { tx = q.rx; ty = q.ry; }
      else if (q.lx * q.lx + q.ly * q.ly > 1e-12) { tx = -q.lx; ty = -q.ly; }
      var tl = Math.hypot(tx, ty);
      best = { x: q.x, y: q.y, d: d, kind: '锚点',
               tangent: tl > 1e-12 ? { x: tx / tl, y: ty / tl } : null };
    }
  }""", "snap-anchor")

rep("""  for (i = 0; i < SNAP.centers.length; i++) {
    q = SNAP.centers[i]; d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= tol && (!best || d < best.d)) best = { x: q.x, y: q.y, d: d, kind: '中心', tangent: null };
  }""",
"""  for (i = 0; i < SNAP.centers.length; i++) {
    q = SNAP.centers[i]; d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= tol && (!best || d < best.d)) {
      best = { x: q.x, y: q.y, d: d, kind: q.self ? '圆心' : '中心', tangent: null };
    }
  }""", "snap-center")

# ---- 预设：存相对量，载入后还原成文档坐标
rep("    st.c2 = p.pin.c2 ? { k: p.pin.c2.k, ang: p.pin.c2.angDeg * D2R } : { k: 1 / 3, ang: 0 };",
"""    st.c2 = p.pin.c2 ? { k: p.pin.c2.k, ang: p.pin.c2.angDeg * D2R } : { k: 1 / 3, ang: 0 };
    // 0.1.23：c2Abs 是运行时真值。预设里是相对量，等这次 draw 拿到 P/E 后还原一次。
    st.c2Abs = null; st.c2Restore = { k: st.c2.k, ang: st.c2.ang };""", "preset")

rep("var VER = '0.1.22';", "var VER = '0.1.23';", "ver")

if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))
print("ok main.js part2")

H = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\index.html")
raw2 = H.read_bytes(); crlf2 = b"\r\n" in raw2
h = raw2.decode("utf-8").replace("\r\n", "\n")
if h.count("?v=0.1.22") != 3:
    print("FAIL ver html hits=%d" % h.count("?v=0.1.22")); sys.exit(1)
h = h.replace("?v=0.1.22", "?v=0.1.23")
if crlf2: h = h.replace("\n", "\r\n")
H.write_bytes(h.encode("utf-8"))
print("ok index.html x3")
