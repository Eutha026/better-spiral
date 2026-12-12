# -*- coding: utf-8 -*-
"""0.1.25：把手柄的方向锁加回来（默认沿当前方向改长度；垂直分量 > 12° 才解锁；Ctrl 临时自由）。"""
import sys, pathlib

M = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
H = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\index.html")
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")


def rep(old, new, n=1):
    global t
    got = t.count(old)
    if got != n:
        print("FAIL hits=%d for %r" % (got, old[:60])); sys.exit(1)
    t = t.replace(old, new, n)


# 1) state
rep("  c2Rel: { k: 1 / 3, ang: 0 },   // 相对钉的真值：手柄相对 P→E 弦的比例与夹角",
    """  c2Rel: { k: 1 / 3, ang: 0 },   // 相对钉的真值：手柄相对 P→E 弦的比例与夹角
  c2Free: false,                 // 本次拖拽是否已破锁（垂直分量超过 12° 后置 true）
  ctrlNow: false,                // 拖拽时是否按着 Ctrl（临时自由）""")

# 2) onMove 记录 ctrl
rep("  if (dragGrip) { applyGrip(d); return; }",
    "  if (dragGrip) { st.ctrlNow = !!(e.ctrlKey || e.metaKey); applyGrip(d); return; }")

# 3) applyGrip 的 c2 分支：先锁后解
rep("""  } else if (st.grip === 'c2') {
    // 钉子端手柄：直接落在光标处（文档坐标），要长要转都随你。
    // 切点端恒为 G1，不给调。
    st.c2Abs = { x: d.x, y: d.y };
    var vx = d.x - g.p.x, vy = d.y - g.p.y, len = Math.hypot(vx, vy);""",
"""  } else if (st.grip === 'c2') {
    // 钉子端手柄：默认只沿「当前方向」改长度（一维锁），
    // 垂直分量超过 12° 才解锁；按住 Ctrl 临时自由。切点端恒为 G1，不给调。
    var tgL = TMP.sol && TMP.sol.pin;
    var ux = 0, uy = 0;
    if (tgL && tgL.mode === 'tag' && tgL.C2) {
      var dxu = tgL.C2.x - g.p.x, dyu = tgL.C2.y - g.p.y, ul = Math.hypot(dxu, dyu);
      if (ul > 1e-9) { ux = dxu / ul; uy = dyu / ul; }
    }
    if (!ux && !uy && tgL && tgL.tanE) { ux = -tgL.tanE.x; uy = -tgL.tanE.y; }
    var vx = d.x - g.p.x, vy = d.y - g.p.y;
    if (!st.c2Free && !st.ctrlNow && (ux || uy)) {
      var along = vx * ux + vy * uy;
      var perp = Math.abs(vx * uy - vy * ux);
      if (perp > Math.max(1.5, Math.abs(along) * 0.2126)) st.c2Free = true;   // tan12°
      else { vx = ux * along; vy = uy * along; d = { x: g.p.x + vx, y: g.p.y + vy }; }
    }
    st.c2Abs = { x: d.x, y: d.y };
    var len = Math.hypot(vx, vy);""")

# 4) onUp 复位破锁标记
rep("  if (dragGrip) { dragGrip = null; st.grip = null; st.lastSnap = null; draw(); return; }",
    "  if (dragGrip) { dragGrip = null; st.grip = null; st.lastSnap = null; st.c2Free = false; st.ctrlNow = false; draw(); return; }")

# 5) 版本
rep("var VER = '0.1.24';", "var VER = '0.1.25';")

if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))

h = H.read_text(encoding="utf-8")
n = h.count("?v=0.1.24")
if n != 3:
    print("FAIL html hits=%d" % n); sys.exit(1)
H.write_text(h.replace("?v=0.1.24", "?v=0.1.25"), encoding="utf-8")
print("ok 0.1.25")
