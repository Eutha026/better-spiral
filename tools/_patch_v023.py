# -*- coding: utf-8 -*-
"""0.1.23：C2 改存文档坐标（拖钉/拖切点时手柄不动）、锚点按手柄算切线、
   拖本体圆心吸附、自身圆心入池、滚轮照 Ai 四键。"""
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

# ---------- 1. state
rep("  c2: { k: 1 / 3, ang: 0 },",
    "  c2: { k: 1 / 3, ang: 0 },      // 派生量：每帧由 c2Abs 反算，不再被别处写\n"
    "  c2Abs: null,                   // 运行时真值：手柄的文档坐标（拖钉/拖切点时它不动）\n"
    "  c2Restore: null,               // 预设载入后用相对量还原一次的暂存", "state")

# ---------- 2. 三个 c2 函数重写
rep("""/** 吸在曲线上时：把钉端手柄甩到参考的切线方向，尾巴顺着参考进去 */
function alignC2(tan) {
  if (st.pinMode !== 'tag' || !tan) return;
  var o = makeOpt(); if (!o) return;
  var sol = S.solve(o), tg = sol && sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  var bx = (tg.E.x - tg.P.x) / tg.d, by = (tg.E.y - tg.P.y) / tg.d;
  var wx = -tan.x, wy = -tan.y;
  var ang = Math.atan2(bx * wy - by * wx, bx * wx + by * wy);
  var k = (st.c2 && isFinite(st.c2.k)) ? st.c2.k : 1 / 3;
  st.c2 = { k: k, ang: ang };
  st.c2Lock = true; st.c2Ray = ang;
}
/** 重新吸附/切点移动之后：方向按当前切线重算，长度比例原样保留 */
function recomputeC2Dir() {
  var g = gripPts(); if (!g || !g.tan) return;
  var bx = (g.e.x - g.p.x) / g.d, by = (g.e.y - g.p.y) / g.d;
  var wx = -g.tan.x, wy = -g.tan.y;
  var ang = Math.atan2(bx * wy - by * wx, bx * wx + by * wy);
  var k = (st.c2 && isFinite(st.c2.k)) ? st.c2.k : 1 / 3;
  st.c2 = { k: k, ang: ang };
  st.c2Ray = ang;
}
/** 双击重合点：长度复位到 d/3，方向取当前切线 */
function resetC2() {
  var g = gripPts(); if (!g) return;
  var ang = 0;
  if (g.tan) {
    var bx = (g.e.x - g.p.x) / g.d, by = (g.e.y - g.p.y) / g.d;
    var wx = -g.tan.x, wy = -g.tan.y;
    ang = Math.atan2(bx * wy - by * wx, bx * wx + by * wy);
  }
  st.c2 = { k: 1 / 3, ang: ang };
  st.c2Lock = true; st.c2Ray = ang;
  toast('手柄长度已复位成 1/3');
  syncUI(); draw();
}""",
"""/** 弦方向 b（P→E）与某方向的夹角；核里 C2 = P + rot(b, ang)·d·k */
function c2AngleTo(P, E, vx, vy) {
  var dx = E.x - P.x, dy = E.y - P.y, d = Math.hypot(dx, dy) || 1;
  var bx = dx / d, by = dy / d;
  return Math.atan2(bx * vy - by * vx, bx * vx + by * vy);
}
/** 由 (k, ang) 反算手柄的文档坐标 */
function c2PointAt(P, E, k, ang) {
  var dx = E.x - P.x, dy = E.y - P.y, d = Math.hypot(dx, dy);
  if (!(d > 1e-9)) return null;
  var bx = dx / d, by = dy / d;
  var ux = bx * Math.cos(ang) - by * Math.sin(ang);
  var uy = bx * Math.sin(ang) + by * Math.cos(ang);
  return { x: P.x + ux * d * k, y: P.y + uy * d * k };
}
/** 每帧：c2Abs → st.c2；没有 c2Abs 就先按当前解冻一次 */
function c2Run() {
  if (st.pinMode !== 'tag' || !st.pin) return;
  var tg = TMP.sol && TMP.sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  if (!st.c2Abs || st.c2Restore) {
    var k = st.c2Restore ? st.c2Restore.k : (st.c2 ? st.c2.k : 1 / 3);
    var ang = st.c2Restore ? st.c2Restore.ang : (st.c2 ? st.c2.ang : 0);
    st.c2Abs = c2PointAt(st.pin, tg.E, k, ang);
    st.c2Restore = null;
  }
  if (!st.c2Abs) return;
  var dx = tg.E.x - st.pin.x, dy = tg.E.y - st.pin.y, d = Math.hypot(dx, dy);
  if (!(d > 1e-9)) return;
  var bx = dx / d, by = dy / d;
  var ux = st.c2Abs.x - st.pin.x, uy = st.c2Abs.y - st.pin.y;
  var ul = Math.hypot(ux, uy);
  st.c2 = { k: ul / d, ang: Math.atan2(bx * uy - by * ux, bx * ux + by * uy) };
}
/** 吸在参考上：把手柄方向转到切线（长度保持），手柄落在文档坐标里不再动 */
function alignC2(tan) {
  if (st.pinMode !== 'tag' || !tan || !st.pin) return;
  var tg = TMP.sol && TMP.sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  var k = st.c2 && isFinite(st.c2.k) ? st.c2.k : 1 / 3;
  var ang = c2AngleTo(st.pin, tg.E, -tan.x, -tan.y);
  var p = c2PointAt(st.pin, tg.E, k, ang);
  if (p) { st.c2Abs = p; st.c2 = { k: k, ang: ang }; }
}
/** 没有切线（尖角/中心）时按弦方向放，绝不沿用旧值 */
function alignC2Chord() {
  if (st.pinMode !== 'tag' || !st.pin) return;
  var tg = TMP.sol && TMP.sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  var k = st.c2 && isFinite(st.c2.k) ? st.c2.k : 1 / 3;
  var p = c2PointAt(st.pin, tg.E, k, 0);
  if (p) { st.c2Abs = p; st.c2 = { k: k, ang: 0 }; }
}
/** 双击重合点：长度复位到 d/3，方向取当前切线 */
function resetC2() {
  if (!st.pin) return;
  var tg = TMP.sol && TMP.sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  var ang = tg.tanE ? c2AngleTo(st.pin, tg.E, -tg.tanE.x, -tg.tanE.y) : 0;
  var p = c2PointAt(st.pin, tg.E, 1 / 3, ang);
  if (p) { st.c2Abs = p; st.c2 = { k: 1 / 3, ang: ang }; }
  toast('手柄长度已复位成 1/3');
  syncUI(); draw();
}""", "c2fns")

# ---------- 3. setPinAt：有切线用切线，没有就按弦
rep("  if (sn && sn.tangent) alignC2(sn.tangent);",
    "  if (sn) { if (sn.tangent) alignC2(sn.tangent); else alignC2Chord(); }", "setPinAt")

# ---------- 4. pinRatio 里先跑 c2Run
rep("""    if (!st.pin) return null;
    return { mode: 'tag', x: st.pin.x, y: st.pin.y, cutFrac: st.cutFrac || 0.2,
             c2: st.c2 };""",
"""    if (!st.pin) return null;
    c2Run();
    return { mode: 'tag', x: st.pin.x, y: st.pin.y, cutFrac: st.cutFrac || 0.2,
             c2: st.c2 };""", "pinRatio")

# ---------- 5. applyGrip：c2 直接落文档坐标；e 限制在当前切点邻域
rep("""  else if (st.grip === 'e') {
    // 沿螺线找最近点 → 反推「切断多少弧长」
    var sol = TMP.sol, o = makeOpt();
    if (!sol || !o) return;
    var pt = S.pointFn(sol, o), best = 0, bd = Infinity;
    for (var i = 0; i <= 160; i++) {
      var th = sol.thetaEnd * (0.06 + 0.94 * i / 160);
      var q = pt(th);
      var dd = Math.hypot(q.x - d.x, q.y - d.y);
      if (dd < bd) { bd = dd; best = th; }
    }
    st.cutFrac = S.cutFracAtTheta(sol, best);
    st.pin = { x: st.pin.x, y: st.pin.y };
  } else if (st.grip === 'c2') {""",
"""  } else if (st.grip === 'e') {
    // 沿螺线找最近点 → 反推「切断多少弧长」
    // 0.1.23：只在本段邻域里找（±15% 弧长）。整条搜索会让 E 在末端与内圈贴近处
    // 直接翻到另一圈上（实测：拖到头会跳到另一端）。
    var sol = TMP.sol, o = makeOpt();
    if (!sol || !o) return;
    var pt = S.pointFn(sol, o), best = 0, bd = Infinity;
    var th0 = (sol.pin && sol.pin.cutTheta) ? sol.pin.cutTheta : sol.thetaEnd * 0.8;
    var win = sol.thetaEnd * 0.15;
    var lo = Math.max(sol.thetaEnd * 0.06, th0 - win), hi = Math.min(sol.thetaEnd, th0 + win);
    for (var i = 0; i <= 80; i++) {
      var th = lo + (hi - lo) * i / 80;
      var q = pt(th);
      var dd = Math.hypot(q.x - d.x, q.y - d.y);
      if (dd < bd) { bd = dd; best = th; }
    }
    st.cutFrac = S.cutFracAtTheta(sol, best);
    st.pin = { x: st.pin.x, y: st.pin.y };
  } else if (st.grip === 'c2') {""", "applyGrip-e")

rep("""  } else if (st.grip === 'c2') {
    // 钉子端手柄：切点端恒为 G1，不给调。
    // 0.1.19 起「吸过之后只调长度」：光标离导轨超过 20px 才破锁（本次拖拽内保持自由，松手结束）。
    var base = { x: (g.e.x - g.p.x) / g.d, y: (g.e.y - g.p.y) / g.d };
    var vx = d.x - g.p.x, vy = d.y - g.p.y;
    var len = Math.hypot(vx, vy);
    var ang = (len < 1e-9) ? (st.c2 ? st.c2.ang : 0)
      : Math.atan2(base.x * vy - base.y * vx, base.x * vx + base.y * vy);
    if (st.c2Lock && !st.c2Free) {
      // 导轨方向直接取「当前 C2 相对 P」的方向（不要自己按 ang 反推，符号约定容易错）
      var rx = g.c2.x - g.p.x, ry = g.c2.y - g.p.y;
      var rl = Math.hypot(rx, ry);
      if (rl > 1e-9) { rx /= rl; ry /= rl; } else { rx = base.x; ry = base.y; }
      var perp = Math.abs(vx * ry - vy * rx);
      if (perp * (view.scale || 1) > 20) {
        st.c2Free = true;                      // 破锁：一直自由到松手
      } else {
        st.c2 = { k: Math.max(0, (vx * rx + vy * ry) / g.d), ang: st.c2Ray };
        syncUI(); draw(); return;
      }
    }
    st.c2 = { k: Math.max(0, len / g.d), ang: ang };
  }""",
"""  } else if (st.grip === 'c2') {
    // 钉子端手柄：直接落在光标处（文档坐标），要长要转都随你。
    // 切点端恒为 G1，不给调。
    st.c2Abs = { x: d.x, y: d.y };
    var vx = d.x - g.p.x, vy = d.y - g.p.y, len = Math.hypot(vx, vy);
    st.c2 = { k: g.d > 1e-9 ? len / g.d : 1 / 3,
              ang: len < 1e-9 ? 0 : c2AngleTo(g.p, g.e, vx / len, vy / len) };
  }""", "applyGrip-c2")

# ---------- 6. 删掉旧的 c2Lock 调用与字段
rep("""  // E 或 P 动过 → 方向按当前切线重算（长度比例保留）
  // 只有切点真的动了才重算方向。拖钉（'p'）在几何上不动 E，
  // 以前在这里重算会用「螺线切向」覆盖 setPinAt 刚对齐的「参考切向」（2026-12-10 实测）。
  if (st.c2Lock && st.grip === 'e') { recomputeC2Dir(); draw(); }
""", "", "tail")
rep("    materializePin();\n    if (st.c2Lock) recomputeC2Dir();\n    draw(); return;",
    "    materializePin();\n    draw(); return;", "scale")
rep("  materializePin();\n  if (st.c2Lock) recomputeC2Dir();\n  draw();",
    "  materializePin();\n  draw();", "size")
rep("    st.grip = g;\n    st.c2Free = false;", "    st.grip = g;", "down")
rep("  if (dragGrip) { dragGrip = null; st.grip = null; st.lastSnap = null; st.c2Free = false; draw(); return; }",
    "  if (dragGrip) { dragGrip = null; st.grip = null; st.lastSnap = null; draw(); return; }", "up")

# ---------- 7. 拖本体：圆心吸附
rep("""  if (drag.mode === 'move') {
    st.center = { x: drag.c0.x + (d.x - drag.x), y: drag.c0.y + (d.y - drag.y) };
    draw(); return;
  }""",
"""  if (drag.mode === 'move') {
    var nc = { x: drag.c0.x + (d.x - drag.x), y: drag.c0.y + (d.y - drag.y) };
    var spM = snapPt(nc);
    if (spM) { st.center = { x: spM.x, y: spM.y }; st.lastSnap = spM; }
    else { st.center = nc; st.lastSnap = null; }
    draw(); return;
  }""", "move")

# ---------- 8. 滚轮四键
rep("""  cv.addEventListener('wheel', function (e) {
    e.preventDefault();
    var rc = cv.getBoundingClientRect();
    zoomAt(e.clientX - rc.left, e.clientY - rc.top, e.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });""",
"""  cv.addEventListener('wheel', function (e) {
    // 照 Illustrator 的四个键：滚轮=上下、Ctrl=左右、Shift=加速上下、Alt=缩放
    e.preventDefault();
    var rc = cv.getBoundingClientRect();
    var step = e.deltaY || e.deltaX || 0;
    var lim = 2000;
    if (e.altKey) {
      zoomAt(e.clientX - rc.left, e.clientY - rc.top, step < 0 ? 1.12 : 1 / 1.12);
    } else if (e.ctrlKey) {
      view.panX = clamp((view.panX || 0) - step, -lim, lim);
      draw();
    } else if (e.shiftKey) {
      view.panY = clamp((view.panY || 0) - step * 4, -lim, lim);
      draw();
    } else {
      view.panY = clamp((view.panY || 0) - step, -lim, lim);
      draw();
    }
  }, { passive: false });""", "wheel")

if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))
print("ok main.js part1")
