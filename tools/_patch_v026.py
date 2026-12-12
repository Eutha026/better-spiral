# -*- coding: utf-8 -*-
"""0.1.26：方向锁改成「每帧投影 + 滞后带」，可正可反、回带即回锁。"""
import sys, pathlib

M = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
H = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\index.html")
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")


def rep(old, new, n=1):
    global t
    got = t.count(old)
    if got != n:
        print("FAIL hits=%d for %r" % (got, old[:70])); sys.exit(1)
    t = t.replace(old, new, n)


# 1) 常量
rep("var SHELL_N = 720;", "var SHELL_N = 720;\nvar LOCK_TOL = 12;   // 方向锁的滞后带宽（屏幕像素）：离轴超过它就自由，回到带内立刻回锁")

# 2) state 去掉 c2Free
rep("""  c2Free: false,                 // 本次拖拽是否已破锁（垂直分量超过 12° 后置 true）
  ctrlNow: false,                // 拖拽时是否按着 Ctrl（临时自由）""",
    "  ctrlNow: false,                // 拖拽时是否按着 Ctrl（临时自由）")

# 3) c2 分支：无状态投影
rep("""  } else if (st.grip === 'c2') {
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
    st.c2Abs = { x: d.x, y: d.y };""",
"""  } else if (st.grip === 'c2') {
    // 钉子端手柄 = 一维约束：每帧把光标投影到「当前轴」上（轴随手柄方向走）。
    // 光标离轴的横向距离超过 LOCK_TOL 个屏幕像素才自由；一回到带内立刻回锁。
    // 投影参数允许为负 —— 于是穿轴就是翻到另一边，不再需要「解锁」这个动作。
    // 按住 Ctrl = 临时自由。切点端恒为 G1，不给调。
    var tgL = TMP.sol && TMP.sol.pin;
    var ux = 0, uy = 0;
    if (tgL && tgL.mode === 'tag' && tgL.C2) {
      var dxu = tgL.C2.x - g.p.x, dyu = tgL.C2.y - g.p.y, ul = Math.hypot(dxu, dyu);
      if (ul > 1e-9) { ux = dxu / ul; uy = dyu / ul; }
    }
    if ((!ux && !uy) && tgL && tgL.tanE) { ux = -tgL.tanE.x; uy = -tgL.tanE.y; }
    var vx = d.x - g.p.x, vy = d.y - g.p.y;
    if (!st.ctrlNow && (ux || uy)) {
      var along = vx * ux + vy * uy;
      var perpPx = Math.abs(vx * uy - vy * ux) * (view.scale || 1);
      if (perpPx <= LOCK_TOL) {
        d = { x: g.p.x + ux * along, y: g.p.y + uy * along };
        vx = d.x - g.p.x; vy = d.y - g.p.y;
      }
    }
    st.c2Abs = { x: d.x, y: d.y };""")

# 4) onUp 复位里去掉 c2Free
rep("st.lastSnap = null; st.c2Free = false; st.ctrlNow = false; draw(); return; }",
    "st.lastSnap = null; st.ctrlNow = false; draw(); return; }")

# 5) 版本
rep("var VER = '0.1.25';", "var VER = '0.1.26';")

if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))

h = H.read_text(encoding="utf-8")
n = h.count("?v=0.1.25")
if n != 3:
    print("FAIL html hits=%d" % n); sys.exit(1)
H.write_text(h.replace("?v=0.1.25", "?v=0.1.26"), encoding="utf-8")
print("ok 0.1.26")
