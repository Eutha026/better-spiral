# -*- coding: utf-8 -*-
"""0.1.18：清 12 条 —— T2 死代码、B1 点空、B2 绝对钉手柄、B3 预设模式、T1 fitView、
   B4 按键自证、T3 版本自检、N1 参考吸附。每处替换都断言命中 1 次。"""
import re, sys, pathlib

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
M = ROOT / "js/main.js"
H = ROOT / "index.html"
C = ROOT / "css/main.css"


def load(p):
    raw = p.read_bytes()
    crlf = b"\r\n" in raw
    t = raw.decode("utf-8")
    return (t.replace("\r\n", "\n") if crlf else t), crlf


def save(p, t, crlf):
    if crlf:
        t = t.replace("\r\n", "\n").replace("\n", "\r\n")
    p.write_bytes(t.encode("utf-8"))


def rep(t, old, new, tag):
    n = t.count(old)
    if n != 1:
        print("FAIL %-18s hits=%d" % (tag, n))
        sys.exit(1)
    return t.replace(old, new, 1)


js, js_crlf = load(M)
html, html_crlf = load(H)
css, css_crlf = load(C)

# ---------------------------------------------------------------- T3 版本常量 + 自检
js = rep(js, "// ------------------------------------------------------------------ 错误可见化", "var VER = '0.1.18';\n\n// ------------------------------------------------------------------ 错误可见化", "VER")

js = re.subn(r"'JS 0\.1\.1\d 已加载", "'JS ' + VER + ' 已加载", js)[0]

SELFCHECK = """
/** T3：脚本版本与页面 v= 参数不一致 → 说明 CEP 缓存了 HTML，红字提醒 */
function selfCheck() {
  var s = document.querySelector('script[src*="main.js"]');
  var m = s && /[?&]v=([0-9.]+)/.exec(s.src || '');
  var pageV = m ? m[1] : '?';
  if (pageV !== VER) showFatal('版本混装：脚本 ' + VER + ' / 页面 v=' + pageV + '（CEP 缓存了 HTML，重开面板）');
}
"""
js = rep(js, "function logErr(msg) {", SELFCHECK + "function logErr(msg) {", "selfCheck")

# ---------------------------------------------------------------- T2 删 tipPoint
js = rep(js, """function tipPoint() {
  return { x: st.center.x + st.rEnd * Math.cos(st.thetaV),
           y: st.center.y + st.rEnd * Math.sin(st.thetaV) };
}
""", "", "del tipPoint")

# ---------------------------------------------------------------- T2 pinFromRel / pinToRel
js = rep(js, """/** 相对量 → 文档坐标。tag 的钉允许甩到外端之外，mid 必须落在内侧 */
function pinFromRel(pr) {
  if (!pr || !st.center || !st.rEnd) return null;
  if (st.pinMode === 'end') return tipPoint();
  var a = st.pinMode === 'tag'
    ? st.thetaV + (pr.angDeg || 0) * D2R
    : st.thetaV + (pr.backDeg || 0) * D2R * (st.ccw ? 1 : -1);
  var hi = st.pinMode === 'tag' ? 3 : 0.985;
  var r = clamp(pr.rRatio, 0.02, hi) * st.rEnd;
  return { x: st.center.x + r * Math.cos(a), y: st.center.y + r * Math.sin(a) };
}""", """/** 相对量 → 文档坐标（只服务「末端脱轨」：钉允许甩到外端之外） */
function pinFromRel(pr) {
  if (!pr || !st.center || !st.rEnd || st.pinMode !== 'tag') return null;
  var a = st.thetaV + (pr.angDeg || 0) * D2R;
  var r = clamp(pr.rRatio, 0.02, 3) * st.rEnd;
  return { x: st.center.x + r * Math.cos(a), y: st.center.y + r * Math.sin(a) };
}""", "pinFromRel")

js = rep(js, """function pinToRel(P) {
  if (!P || !st.center || !st.rEnd) return null;
  if (st.pinMode === 'end') return { rRatio: 1, backDeg: 0 };
  var dx = P.x - st.center.x, dy = P.y - st.center.y, d = Math.hypot(dx, dy);
  if (d < 1e-9) return null;
  var a = Math.atan2(dy, dx);
  if (st.pinMode === 'tag') {
    return { rRatio: clamp(d / st.rEnd, 0.02, 3),
             angDeg: ((a - st.thetaV) * R2D + 540) % 360 - 180 };
  }
  var back = st.ccw ? S.norm2pi(a - st.thetaV) : S.norm2pi(st.thetaV - a);
  return { rRatio: clamp(d / st.rEnd, 0.02, 0.985), backDeg: back * R2D };
}""", """function pinToRel(P) {
  if (!P || !st.center || !st.rEnd || st.pinMode !== 'tag') return null;
  var dx = P.x - st.center.x, dy = P.y - st.center.y, d = Math.hypot(dx, dy);
  if (d < 1e-9) return null;
  var a = Math.atan2(dy, dx);
  return { rRatio: clamp(d / st.rEnd, 0.02, 3),
           angDeg: ((a - st.thetaV) * R2D + 540) % 360 - 180 };
}""", "pinToRel")

# ---------------------------------------------------------------- N1 吸附（插在 setPinAt 之前）
SNAP = """
/* ---------------------------------------------------------------- 参考吸附（N1）
   参考只提供几何：锚点、对象包围盒中心、闭合子路径质心、以及路径上的任意点。
   命中半径 12 屏幕像素；吸附成功 = 钉自动转绝对（从此钉死），若吸在曲线上则把手柄甩到切线方向。 */
var SNAP = null;
function buildSnap() {
  SNAP = null;
  var r = st.ref;
  if (!r || !r.items) return;
  var segs = [], anchors = [], centers = [];
  function seg(a, b) {
    var c1 = { x: a[0] + (a[4] || 0), y: a[1] + (a[5] || 0) };
    var c2 = { x: b[0] + (b[2] || 0), y: b[1] + (b[3] || 0) };
    segs.push({ p0: { x: a[0], y: a[1] }, c1: c1, c2: c2, p3: { x: b[0], y: b[1] } });
  }
  r.items.forEach(function (it) {
    if (it.bounds) centers.push({ x: (it.bounds[0] + it.bounds[2]) / 2, y: (it.bounds[1] + it.bounds[3]) / 2 });
    (it.paths || []).forEach(function (p) {
      var pts = p.pts || [];
      if (pts.length < 2) return;
      pts.forEach(function (q) { anchors.push({ x: q[0], y: q[1] }); });
      for (var i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1]);
      if (p.closed) {
        seg(pts[pts.length - 1], pts[0]);
        // 闭合路径的质心：用锚点做面积加权的多边形质心，比包围盒中心更像「视觉上的中心」
        var A = 0, cx = 0, cy = 0;
        for (var k = 0; k < pts.length; k++) {
          var a = pts[k], b = pts[(k + 1) % pts.length];
          var cr = a[0] * b[1] - b[0] * a[1];
          A += cr; cx += (a[0] + b[0]) * cr; cy += (a[1] + b[1]) * cr;
        }
        if (Math.abs(A) > 1e-9) centers.push({ x: cx / (3 * A), y: cy / (3 * A) });
      }
    });
  });
  SNAP = { segs: segs, anchors: anchors, centers: centers };
}
function segAt(s, t) {
  var u = 1 - t;
  var a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * s.p0.x + b * s.c1.x + c * s.c2.x + d * s.p3.x,
           y: a * s.p0.y + b * s.c1.y + c * s.c2.y + d * s.p3.y };
}
function segTan(s, t) {
  var u = 1 - t;
  var x = 3 * u * u * (s.c1.x - s.p0.x) + 6 * u * t * (s.c2.x - s.c1.x) + 3 * t * t * (s.p3.x - s.c2.x);
  var y = 3 * u * u * (s.c1.y - s.p0.y) + 6 * u * t * (s.c2.y - s.c1.y) + 3 * t * t * (s.p3.y - s.c2.y);
  var l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}
/** 最近点：锚点/中心优先（12px），其次曲线（先 24 点粗扫，再三分收紧） */
function snapPt(p) {
  if (!SNAP) return null;
  var tol = 12 / (view.scale || 1), i, q, d, best = null;
  for (i = 0; i < SNAP.anchors.length; i++) {
    q = SNAP.anchors[i]; d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= tol && (!best || d < best.d)) best = { x: q.x, y: q.y, d: d, kind: '锚点', tangent: null };
  }
  for (i = 0; i < SNAP.centers.length; i++) {
    q = SNAP.centers[i]; d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= tol && (!best || d < best.d)) best = { x: q.x, y: q.y, d: d, kind: '中心', tangent: null };
  }
  if (best) return best;
  var bd = Infinity, bs = null, bt = 0;
  for (i = 0; i < SNAP.segs.length; i++) {
    var s = SNAP.segs[i];
    for (var k = 0; k <= 24; k++) {
      q = segAt(s, k / 24); d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < bd) { bd = d; bs = s; bt = k / 24; }
    }
  }
  if (!bs || bd > tol) return null;
  var lo = Math.max(0, bt - 1 / 24), hi = Math.min(1, bt + 1 / 24);
  for (i = 0; i < 18; i++) {
    var m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    var q1 = segAt(bs, m1), q2 = segAt(bs, m2);
    if (Math.hypot(p.x - q1.x, p.y - q1.y) < Math.hypot(p.x - q2.x, p.y - q2.y)) hi = m2; else lo = m1;
  }
  var tf = (lo + hi) / 2, qq = segAt(bs, tf);
  return { x: qq.x, y: qq.y, d: Math.hypot(p.x - qq.x, p.y - qq.y), kind: '曲线', tangent: segTan(bs, tf) };
}
/** 吸在曲线上时：把钉端手柄甩到参考的切线方向，尾巴顺着参考进去 */
function alignC2(tan) {
  if (st.pinMode !== 'tag' || !tan) return;
  var o = makeOpt(); if (!o) return;
  var sol = S.solve(o), tg = sol && sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  var bx = (tg.E.x - tg.P.x) / tg.d, by = (tg.E.y - tg.P.y) / tg.d;
  var wx = -tan.x, wy = -tan.y;
  var ang = Math.atan2(bx * wy - by * wx, bx * wx + by * wy);
  st.c2 = { k: 1 / 3, ang: ang };
}
"""
js = rep(js, "/** 用户落钉：先落坐标，相对钉再顺手记下相对量 */", SNAP + "/** 用户落钉：先吸参考，再落坐标 */", "snap block")

# ---------------------------------------------------------------- B1/B2/N1 setPinAt
js = rep(js, """function setPinAt(P) {
  if (!P) return;
  st.pendingPin = null;
  if (!st.center || !st.rEnd) { st.pin = { x: P.x, y: P.y }; return; }
  if (st.pinKind === 'rel') {
    if (st.pinMode === 'end') {
      // 末端收在：钉就是外端，改钉等于改半径与朝向
      var dx = P.x - st.center.x, dy = P.y - st.center.y, d = Math.hypot(dx, dy);
      if (d >= 0.5) { st.rEnd = d; st.thetaV = Math.atan2(dy, dx); }
      st.pin = { x: P.x, y: P.y };
      return;
    }
    var q = pinToRel(P);
    if (q) st.pinRel = q;
  }
  st.pin = { x: P.x, y: P.y };
}""", """function setPinAt(P) {
  if (!P) return;
  st.pendingPin = null;
  var sn = snapPt(P);
  if (sn) {
    P = { x: sn.x, y: sn.y };
    if (st.pinKind !== 'abs') { st.pinKind = 'abs'; savePinKind(); toast('已吸到参考' + sn.kind + '，这颗钉从此钉死'); }
  }
  if (!st.center || !st.rEnd) { st.pin = { x: P.x, y: P.y }; return; }
  if (st.pinKind === 'rel') {
    var q = pinToRel(P);
    if (q) st.pinRel = q;
  }
  st.pin = { x: P.x, y: P.y };
  if (sn && sn.tangent) alignC2(sn.tangent);
}""", "setPinAt")

# ---------------------------------------------------------------- T2 pinRatio / endFromPin
js = rep(js, """  if (st.pinMode !== 'mid' || !st.pin || !st.center || !st.rEnd) return null;
  var dx = st.pin.x - st.center.x, dy = st.pin.y - st.center.y;
  var d = Math.hypot(dx, dy);
  if (d < 1e-6) return null;
  var rRatio = clamp(d / st.rEnd, 0.02, 0.985);
  var aPin = Math.atan2(dy, dx);
  var back = st.ccw ? S.norm2pi(aPin - st.thetaV) : S.norm2pi(st.thetaV - aPin);
  if (back < 1e-4) back = 1e-4;
  return { mode: 'mid', rRatio: rRatio, backRad: back };
}""", """  return null;
}""", "pinRatio")

js = rep(js, """function endFromPin() {
  // 相对钉时半径与朝向是主数据，钉只是外端的投影，不能再反过来定几何
  if (st.pinMode !== 'end' || st.pinKind !== 'abs' || !st.pin || !st.center) return null;
  var dx = st.pin.x - st.center.x, dy = st.pin.y - st.center.y;
  var d = Math.hypot(dx, dy);
  if (d < 0.5) return null;
  return { rEnd: d, thetaV: Math.atan2(dy, dx) };
}
""", "", "del endFromPin")

js = rep(js, """  if (!st.center) return null;
  var p = endFromPin();
  var rEnd = p ? p.rEnd : st.rEnd;
  var thetaV = p ? p.thetaV : st.thetaV;""", """  if (!st.center) return null;
  var rEnd = st.rEnd, thetaV = st.thetaV;""", "makeOpt")

# ---------------------------------------------------------------- T2 syncDerived
js = rep(js, """function syncDerived() {
  var solved = !!(st.pinMode === 'mid' && st.pin && TMP.sol);
  $('in-turns').readOnly = solved;
  $('in-turns').classList.toggle('ro', solved);
  $('hint-turns').hidden = !solved;
  if (solved) {
    $('in-turns').value = num(TMP.sol.turns, 2);
    $('hint-turns').textContent = '由钉解出';
  }
  if (st.family === 'log') {
    var rg = $('in-growth');
    rg.readOnly = solved;
    rg.classList.toggle('ro', solved);
    if (solved) rg.value = num(TMP.sol.growth, 3);
  }
}""", """function syncDerived() {
  // 三种钉模式撤到只剩「末端脱轨」，形状参数不再由钉反解，派生显示只剩放大率
  if (st.family === 'log') { $('in-growth').value = num(st.growth, 3); }
}""", "syncDerived")

# ---------------------------------------------------------------- T2 syncUI$ solved
js = rep(js, """  // 先算出「有没有解」，再显示：下面所有派生值都只认这一个变量
  var solved = !!(st.pinMode === 'mid' && st.pin && TMP.sol);
  var sv = solved ? TMP.sol : null;""", """  // 钉不再反解形状：所有显示都直接读用户输入
  var solved = false, sv = null;""", "syncUI solved")

# ---------------------------------------------------------------- T2 curParams
js = rep(js, """  // 存「实际生效值」：中段经过时圈数与放大率是解出来的，存解出来的那个
  if (st.pinMode === 'mid' && sol && sol.pin) {
    base.pin = { mode: 'mid', rRatio: num(sol.pin.rRatio, 4), backDeg: num(sol.pin.backRad * R2D, 2) };
  } else if (st.pinMode === 'end' && st.pin) {
    // 末端收在的钉就在曲线外端，没有额外自由度：相对量恒为「外端」，只记模式
    base.pin = { mode: 'end', rRatio: 1, backDeg: 0 };
  } else if (st.pinMode === 'tag' && st.pin && st.center && st.rEnd) {""", """  if (st.pinMode === 'tag' && st.pin && st.center && st.rEnd) {""", "curParams")

# ---------------------------------------------------------------- B3 loadPreset
js = rep(js, """  if (p.pin) {
    st.pinMode = p.pin.mode === 'end' ? 'end' : (p.pin.mode === 'tag' ? 'tag' : 'mid');""", """  // B3：mid/end 两种模式已撤，旧预设不再复活（不然会出现「钉存在、开关是关、没有抓手」）
  if (p.pin && p.pin.mode === 'tag') {
    st.pinMode = 'tag';""", "loadPreset mode")

# ---------------------------------------------------------------- B1 onDown 兜底
js = rep(js, """  drag = { mode: 'size', had: has, x: d.x, y: d.y, moved: false };
}""", """  // B1：已有螺线时点空白什么都不做（以前会落进 size 分支，手一抖就把尾端甩到光标）
  if (has) { drag = null; return; }
  drag = { mode: 'size', had: false, x: d.x, y: d.y, moved: false };
}""", "onDown fallback")

# ---------------------------------------------------------------- B2 outerPt / paintHandles
js = rep(js, """/** 外端抓手：相对钉画在钉上（P），绝对钉画在切点 E（钉是固定标记） */""",
         """/** 外端抓手：有钉时一律画在钉上 —— 绝对钉平移本体时，钉与它的抓手一起原地不动 */""", "outerPts doc")
js = rep(js, """  if (st.pinMode === 'tag' && st.pin) {
    if (st.pinKind === 'abs' && TMP.sol && TMP.sol.pin && TMP.sol.pin.mode === 'tag') return TMP.sol.pin.E;
    return st.pin;
  }""", """  if (st.pinMode === 'tag' && st.pin) return st.pin;""", "outerPt")
js = rep(js, """  // 相对钉：钉本身就是手柄（实心菱形），再画圆环只会两个形状叠在一起
  if (st.pinKind === 'rel' && st.pinMode === 'tag' && st.pin) return;""", """  // 有钉：钉本身就是手柄，再画圆环只会两个形状叠在一起
  if (st.pinMode === 'tag' && st.pin) return;""", "paintHandles")

# ---------------------------------------------------------------- T1 fitView 收敛
js = rep(js, """/** 视野自适应：参考 ∪ 螺线，四周留 8% */
function fitView() {
  var bb = bboxOf(refPtsForFit().concat(spiralPtsForFit()));
  if (!bb) { view.zoom = 1; view.panX = 0; view.panY = 0; draw(); return; }
  var keepZ = view.zoom, keepX = view.panX, keepY = view.panY;
  view.zoom = 1; view.panX = 0; view.panY = 0;""", """/** 视野自适应：只服务 ⤢ 按钮（自动 fit 已撤）。参考 ∪ 螺线，四周留 8% */
function fitView() {
  var bb = bboxOf(refPtsForFit().concat(spiralPtsForFit()));
  if (!bb) { view.zoom = 1; view.panX = 0; view.panY = 0; draw(); return; }
  view.zoom = 1; view.panX = 0; view.panY = 0;""", "fitView head")
js = rep(js, """  if (!isFinite(z) || z <= 0) { view.zoom = keepZ; view.panX = keepX; view.panY = keepY; draw(); return; }""",
         """  if (!isFinite(z) || z <= 0) { view.zoom = 1; view.panX = 0; view.panY = 0; draw(); return; }""", "fitView fail")

# ---------------------------------------------------------------- N1 refRefresh 建吸附表
js = rep(js, """    st.ref = d; st.refOn = true; refInfo();""",
         """    st.ref = d; st.refOn = true; buildSnap(); refInfo();""", "refRefresh build")
js = rep(js, """    if (!d) { st.ref = null; refInfo();""", """    if (!d) { st.ref = null; SNAP = null; refInfo();""", "refRefresh clr1")
js = rep(js, """      st.ref = null; refInfo(); draw();""", """      st.ref = null; SNAP = null; refInfo(); draw();""", "refRefresh clr2")

# ---------------------------------------------------------------- B4 按键自证 + 自检调用
js = rep(js, """document.addEventListener('keydown', function (ev) {
  var kk = ev.key;""", """document.addEventListener('keydown', function (ev) {
  var kk = ev.key;
  var lk = $('lastkey');
  if (lk) lk.textContent = '最后按键：' + (kk.length > 1 ? kk : '“' + kk + '”');""", "lastkey")

js = rep(js, """purgeOldPresets();""", """selfCheck();
purgeOldPresets();""", "selfCheck call")

# ---------------------------------------------------------------- 双击召唤也走吸附
js = rep(js, """    st.pinMode = 'tag';
    st.pin = { x: d.x, y: d.y };
    st.pinRel = st.pinKind === 'abs' ? null : pinToRel(st.pin);""", """    st.pinMode = 'tag';
    setPinAt(d);""", "dblclick snap")

save(M, js, js_crlf)

# ---------------------------------------------------------------- index.html
html = re.subn(r"\?v=0\.1\.1\d", "?v=0.1.18", html)[0]
html = rep(html, """<div class="stage-foot" id="stage-foot"></div>""",
           """<div class="stage-foot" id="stage-foot"></div>
      <span class="lk" id="lastkey"></span>""", "lastkey html")
save(H, html, html_crlf)

css = css.rstrip() + "\n\n#lastkey{position:absolute;right:8px;bottom:5px;font:10px/1.4 \"Segoe UI\",\"Microsoft YaHei UI\";color:#6f6f6f;pointer-events:none;z-index:5}\n"
save(C, css, css_crlf)
print("ok 0.1.18 全部替换完成")
