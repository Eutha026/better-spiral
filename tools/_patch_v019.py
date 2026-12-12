# -*- coding: utf-8 -*-
"""0.1.19：删两个死区、C2 一维化、方向重算、吸附环/导轨、双击复位、核里补 0.01pt。
   —— 全部替换一次写入（T3 教训：不要先写一个文件再写另一个）。"""
import pathlib, sys

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
JS = ROOT / "js" / "main.js"
CORE = ROOT / "src" / "spiral-core.js"
HTML = ROOT / "index.html"

def load(p):
    raw = p.read_bytes(); crlf = b"\r\n" in raw
    return raw.decode("utf-8").replace("\r\n", "\n") if crlf else raw.decode("utf-8"), crlf

def save(p, t, crlf):
    if crlf: t = t.replace("\n", "\r\n")
    p.write_bytes(t.encode("utf-8"))

def rep(t, old, new, tag):
    n = t.count(old)
    if n != 1:
        print("FAIL %-12s hits=%d" % (tag, n)); sys.exit(1)
    return t.replace(old, new, 1)

js, c1 = load(JS)
core, c2 = load(CORE)
html, c3 = load(HTML)

# ---------- C1 调节态只认抓手 ----------
js = rep(js, """  // 调节态：一切点击都归钉；先判断抓到了哪个抓手
  if (st.adjust && st.pinMode !== 'none') {
    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;
    if (!g) {
      var gp = gripPts();
      if (gp) {
        var s = view.scale || 1;
        var dp = Math.hypot(d.x - gp.p.x, d.y - gp.p.y) * s;
        var dc = Math.hypot(d.x - gp.c2.x, d.y - gp.c2.y) * s;
        var de = Math.hypot(d.x - gp.e.x, d.y - gp.e.y) * s;
        // 死区：贴着 C2/E 但没抓到（9→15px）→ 无效，避免钉跳一下
        if (dc <= 15 || de <= 15) { drag = null; dragGrip = null; return; }
        // 太远：本次单击无效，钉不动（保留「点哪儿钉去哪儿」，但不接无意的点击）
        if (Math.min(dp, dc, de) > 90) { drag = null; dragGrip = null; return; }
      }
      setPinAt(d); g = 'p';
    }
    st.grip = g;
    dragGrip = { g: g };
    applyGrip(d);
    return;
  }""", """  // 调节态：只认三个抓手（P / C2 / E）。点空白 = 无操作。
  // 0.1.19 起取消「点哪儿钉去哪儿」以及 90px / 15px 两个死区：单击空白没有语义，
  // 要换钉位只有「拖 P」与「双击空白召唤」两条路。
  if (st.adjust && st.pinMode !== 'none') {
    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;
    if (!g) { drag = null; dragGrip = null; return; }
    st.grip = g;
    st.c2Free = false;
    st.lastSnap = null;
    dragGrip = { g: g };
    applyGrip(d);
    return;
  }""", "C1")

# ---------- C2 C2 手柄一维化 ----------
js = rep(js, """  } else if (st.grip === 'c2') {
    // 只允许调「钉子端」手柄：切点端恒为 G1，不给调
    var base = { x: (g.e.x - g.p.x) / g.d, y: (g.e.y - g.p.y) / g.d };
    var vx = d.x - g.p.x, vy = d.y - g.p.y;
    var len = Math.hypot(vx, vy);
    if (len < 1e-6) return;
    var ang = Math.atan2(base.x * vy - base.y * vx, base.x * vx + base.y * vy);
    st.c2 = { k: S.clamp(len / g.d, 0.02, 3), ang: ang };
  }""", """  } else if (st.grip === 'c2') {
    // 钉子端手柄：切点端恒为 G1，不给调。
    // 0.1.19 起「吸过之后只调长度」：光标离导轨超过 20px 才破锁（本次拖拽内保持自由，松手结束）。
    var base = { x: (g.e.x - g.p.x) / g.d, y: (g.e.y - g.p.y) / g.d };
    var vx = d.x - g.p.x, vy = d.y - g.p.y;
    var len = Math.hypot(vx, vy);
    var ang = (len < 1e-9) ? (st.c2 ? st.c2.ang : 0)
      : Math.atan2(base.x * vy - base.y * vx, base.x * vx + base.y * vy);
    if (st.c2Lock && !st.c2Free) {
      var ca = Math.cos(st.c2Ray || 0), sa = Math.sin(st.c2Ray || 0);
      var rx = base.x * ca - base.y * sa, ry = base.x * sa + base.y * ca;
      var perp = Math.abs(vx * ry - vy * rx);
      if (perp * (view.scale || 1) > 20) {
        st.c2Free = true;                      // 破锁：一直自由到松手
      } else {
        st.c2 = { k: Math.max(0, (vx * rx + vy * ry) / g.d), ang: st.c2Ray };
        syncUI(); draw(); return;
      }
    }
    st.c2 = { k: Math.max(0, len / g.d), ang: ang };
  }""", "C2")

# ---------- C3 方向重算：E/P 动过就按新切线 ----------
js = rep(js, """  syncUI(); draw();
}

// ------------------------------------------------------------------ 壳：方位角 → 最外层半径""",
         """  syncUI(); draw();
  // E 或 P 动过 → 方向按当前切线重算（长度比例保留）
  if (st.c2Lock && (st.grip === 'e' || st.grip === 'p')) { recomputeC2Dir(); draw(); }
}

// ------------------------------------------------------------------ 壳：方位角 → 最外层半径""", "C3")

# ---------- C4 alignC2 保留长度 + 记锁 ----------
js = rep(js, """  var ang = Math.atan2(bx * wy - by * wx, bx * wx + by * wy);
  st.c2 = { k: 1 / 3, ang: ang };
}""", """  var ang = Math.atan2(bx * wy - by * wx, bx * wx + by * wy);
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
}""", "C4")

# ---------- C5 吸附后记下目标点（画环）+ 双击复位 ----------
js = rep(js, """  if (sn && sn.tangent) alignC2(sn.tangent);
}""", """  st.lastSnap = sn ? { x: sn.x, y: sn.y, kind: sn.kind } : null;
  if (sn && sn.tangent) alignC2(sn.tangent);
}""", "C5")

js = rep(js, """    // 调节态里双击任意处 = 退出（钉保留）
    if (st.adjust) { exitAdjust(); return; }""",
         """    // 调节态里双击 C2（含与 P 重合）＝长度复位；双击别处＝退出（钉保留）
    if (st.adjust) {
      var dd = s2d(e.clientX - r0.left, e.clientY - r0.top);
      var hp = st.pinMode === 'tag' ? hitTagGrip(dd) : null;
      var gp0 = gripPts();
      var same = gp0 ? Math.hypot(gp0.c2.x - gp0.p.x, gp0.c2.y - gp0.p.y) < 3 : false;
      if (hp === 'c2' || (hp === 'p' && same)) { resetC2(); return; }
      exitAdjust(); return;
    }""", "C5b")

# ---------- C6 scale/size 之后重算方向 ----------
js = rep(js, """    if (!e.shiftKey) st.thetaV = drag.thv0 + (Math.atan2(sdy, sdx) - drag.a0);
    materializePin();
    draw(); return;""", """    if (!e.shiftKey) st.thetaV = drag.thv0 + (Math.atan2(sdy, sdx) - drag.a0);
    materializePin();
    if (st.c2Lock) recomputeC2Dir();
    draw(); return;""", "C6a")

js = rep(js, """  st.rEnd = dist; st.thetaV = Math.atan2(dy, dx);
  materializePin();
  draw();""", """  st.rEnd = dist; st.thetaV = Math.atan2(dy, dx);
  materializePin();
  if (st.c2Lock) recomputeC2Dir();
  draw();""", "C6b")

# ---------- C7 onUp 清理 ----------
js = rep(js, """  if (dragGrip) { dragGrip = null; st.grip = null; draw(); return; }""",
         """  if (dragGrip) { dragGrip = null; st.grip = null; st.lastSnap = null; st.c2Free = false; draw(); return; }""", "C7")

# ---------- C8 拖动中的视觉辅助 ----------
js = rep(js, """  paintTagGrips(ctx, o);""", """  paintAids(ctx);
  paintTagGrips(ctx, o);""", "C8a")

js = rep(js, """/** 末端脱轨的抓手：切点 E、两个手柄、钉子本身。只在主臂上画（其余臂跟着转）。 */""",
         """/** 拖动中的辅助线：吸附目标环 + 手柄的一维导轨 */
function paintAids(ctx) {
  ctx.save();
  if (dragGrip && st.grip === 'c2' && st.c2Lock && !st.c2Free) {
    var g = gripPts();
    if (g) {
      var base = { x: (g.e.x - g.p.x) / g.d, y: (g.e.y - g.p.y) / g.d };
      var ca = Math.cos(st.c2Ray || 0), sa = Math.sin(st.c2Ray || 0);
      var rx = base.x * ca - base.y * sa, ry = base.x * sa + base.y * ca;
      var a = d2s(g.p.x, g.p.y), b = d2s(g.p.x + rx * g.d * 1.2, g.p.y + ry * g.d * 1.2);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(126,231,135,.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  if (st.lastSnap && dragGrip && st.grip === 'p') {
    var q = d2s(st.lastSnap.x, st.lastSnap.y);
    ctx.beginPath(); ctx.arc(q.x, q.y, 7.5, 0, TAU);
    ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.restore();
}
/** 末端脱轨的抓手：切点 E、两个手柄、钉子本身。只在主臂上画（其余臂跟着转）。 */""", "C8b")

# ---------- C9 版本 ----------
js = rep(js, "var VER = '0.1.18';", "var VER = '0.1.19';", "C9")

# ---------- C10 核：零长度手柄补 0.01pt ----------
core = rep(core, """      anchors.push({ x: tg.P.x, y: tg.P.y,
                     inX: tg.C2.x - tg.P.x, inY: tg.C2.y - tg.P.y, outX: 0, outY: 0 });""",
            """      var inX = tg.C2.x - tg.P.x, inY = tg.C2.y - tg.P.y;
      // 落笔层兜底：手柄长度为零时 Ai 会当成「无切线」画成尖角，补 0.01pt（肉眼不可见）
      if (Math.abs(inX) + Math.abs(inY) < 1e-4) {
        var ux = tg.P.x - tg.E.x, uy = tg.P.y - tg.E.y;
        var ul = Math.hypot(ux, uy) || 1;
        inX = ux / ul * 0.01; inY = uy / ul * 0.01;
      }
      anchors.push({ x: tg.P.x, y: tg.P.y,
                     inX: inX, inY: inY, outX: 0, outY: 0 });""", "C10")

# ---------- C11 页面缓存参数 ----------
if html.count("?v=0.1.18") != 3:
    print("FAIL C11 hits=%d" % html.count("?v=0.1.18")); sys.exit(1)
html = html.replace("?v=0.1.18", "?v=0.1.19")

save(JS, js, c1); save(CORE, core, c2); save(HTML, html, c3)
print("OK  main.js + core + index.html 全部写入")
