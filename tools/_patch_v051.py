# -*- coding: utf-8 -*-
"""0.5.1 多钉：每条臂一份钉数据 + 每臂独立解尾巴。
读入即把 CRLF 归一成 \n，全部断言命中 1 次后才统一写盘（半写盘 = 新脚本配旧页面）。
"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = os.path.join(ROOT, 'src', 'spiral-core.js')
MAIN = os.path.join(ROOT, 'js', 'main.js')
HTML = os.path.join(ROOT, 'index.html')


def load(p):
    s = io.open(p, 'rb').read().decode('utf-8')
    crlf = '\r\n' in s
    return s.replace('\r\n', '\n'), crlf


def save(p, s, crlf):
    if crlf:
        s = s.replace('\n', '\r\n')
    io.open(p, 'wb').write(s.encode('utf-8'))


def sub(text, old, new, tag, count=1):
    n = text.count(old)
    if n != count:
        sys.stderr.write('MISS [%s] 期望 %d 次，实际 %d 次\n锚点：\n%s\n' % (tag, count, n, old[:400]))
        raise SystemExit(2)
    print('  ok %-14s x%d' % (tag, count))
    return text.replace(old, new)


# ------------------------------------------------------------------ core
core, core_crlf = load(CORE)

core = sub(core, """  function breaks(sol, o) {
    var thEnd = sol.thetaDraw != null ? sol.thetaDraw : sol.thetaEnd;""",
           """  function breaks(sol, o, thEnd) {
    // 0.5.1 多钉：每条臂的截断角不同，所以 thEnd 由调用方给
    if (thEnd == null) thEnd = sol.thetaDraw != null ? sol.thetaDraw : sol.thetaEnd;""",
           'C1 breaks')

core = sub(core, """  function buildArm(sol, o) {
    var br = breaks(sol, o);""",
           """  function buildArm(sol, o, pinSol, thDraw) {
    // 0.5.1 多钉：pinSol / thDraw 由 buildArms 按臂给；不给就退回单钉
    var br = breaks(sol, o, thDraw);""",
           'C2 buildArm head')

core = sub(core, """    if (sol.pin && sol.pin.mode === 'tag') {
      var tg = sol.pin, lastA = anchors[anchors.length - 1];""",
           """    var pinUse = pinSol === undefined ? sol.pin : pinSol;
    if (pinUse && pinUse.mode === 'tag') {
      var tg = pinUse, lastA = anchors[anchors.length - 1];""",
           'C3 buildArm pin')

core = sub(core, """  function buildArms(sol, o) {
    var n = Math.max(1, Math.round(o.arms || 1));
    var base = buildArm(sol, o).anchors;
    var psi = o.thetaV + Math.PI / n;
    var cx = o.cx || 0, cy = o.cy || 0;
    var out = [];
    for (var i = 0; i < n; i++) {
      var arm;""",
           """  function buildArms(sol, o) {
    var n = Math.max(1, Math.round(o.arms || 1));
    var psi = o.thetaV + Math.PI / n;
    var cx = o.cx || 0, cy = o.cy || 0;
    var pinsA = sol.pins && sol.pins.length ? sol.pins : null;
    var out = [];
    for (var i = 0; i < n; i++) {
      // 每条臂先在自己那份钉上解出尾巴（仍在臂 0 坐标系），再整体做镜像/旋转
      var pk = pinsA ? (pinsA[i] || pinsA[0]) : sol.pin;
      var th = pk && pk.mode === 'tag' ? pk.cutTheta : sol.thetaEnd;
      var base = buildArm(sol, o, pk, th).anchors;
      var arm;""",
           'C4 buildArms')

core = sub(core, """    if (pinTag) sol.pin = solveTag(sol, o, pinTag, warnings);
    sol.thetaDraw = sol.pin && sol.pin.mode === 'tag' ? sol.pin.cutTheta : thetaEnd;""",
           """    // 0.5.1 多钉：o.pins 是每臂一份的钉输入（都在臂 0 坐标系里），各解一次
    var pinList = (o.pins && o.pins.length) ? o.pins : (pinTag ? [pinTag] : null);
    if (pinList) {
      sol.pins = [];
      for (var pkI = 0; pkI < pinList.length; pkI++) {
        var one = pinList[pkI];
        sol.pins.push(one && one.mode === 'tag' ? solveTag(sol, o, one, warnings) : null);
      }
      var ai = o.pinIdx || 0;
      sol.pin = sol.pins[ai] || sol.pins[0] || null;
    }
    sol.thetaDraw = sol.pin && sol.pin.mode === 'tag' ? sol.pin.cutTheta : thetaEnd;""",
           'C5 solve pins')

core = sub(core, """    var perArm = breaks(sol, o).length + (sol.pin && sol.pin.mode === 'tag' ? 1 : 0);
    return { perArm: perArm, total: perArm * Math.max(1, Math.round(o.arms || 1)) };""",
           """    var nA = Math.max(1, Math.round(o.arms || 1)), total = 0;
    var pinsA = sol.pins && sol.pins.length ? sol.pins : null;
    for (var i = 0; i < nA; i++) {
      var pk = pinsA ? (pinsA[i] || pinsA[0]) : sol.pin;
      var th = pk && pk.mode === 'tag' ? pk.cutTheta : sol.thetaEnd;
      total += breaks(sol, o, th).length + (pk && pk.mode === 'tag' ? 1 : 0);
    }
    return { perArm: Math.round(total / nA), total: total };""",
           'C6 anchorCount')

# ------------------------------------------------------------------ main.js
main, main_crlf = load(MAIN)

main = sub(main, """  pinMode: 'none', pin: null, pinKind: 'rel', pinRel: null, cutFrac: 0.2,""",
           """  pinMode: 'none', pin: null, pinKind: 'rel', pinRel: null, cutFrac: 0.2,
  pins: [], pinIdx: 0,              // 0.5.1 多钉：每条臂一份；上面那几个字段是「当前臂」的视图""",
           'M1 state')

OLD_SYNC = """/** 相对钉：每次绘制前从参数重建 st.pin，保证「没改螺线 ⇒ 几何不变」 */
function syncPin() {
  if (st.pinKind !== 'rel' || st.pinMode === 'none') return;
  var P = pinFromRel(st.pinRel);
  if (P) st.pin = P;
}"""

NEW_SYNC = """/* ---------------------------------------------------------------- 多钉（0.5.1）
   每条臂一份钉，存在 st.pins[k]，坐标一律是「臂 0 坐标系」（也就是本体的坐标系）；
   画到第 k 条臂时再走一次 armPoint。绝对钉另存文档坐标 pinAbs，解之前用 invArmPoint 变回去。
   st.pin / st.pinRel / st.cutFrac / st.c2Rel / st.c2Abs 只是「当前臂」的视图，老的交互代码照旧读它们。 */
var PINCOL = ['#7ee787', '#79c0ff', '#ffb454', '#ff7eb6', '#d2a8ff', '#56d4dd', '#f0883e', '#a5d6ff'];
function blankPin() {
  return { rel: null, pinAbs: null, cutFrac: 0.2,
           c2Rel: { k: 1 / 3, ang: 0 }, c2Abs: null };
}
function clonePin(p) {
  p = p || blankPin();
  return { rel: p.rel ? { rRatio: p.rel.rRatio, angDeg: p.rel.angDeg } : null,
           pinAbs: p.pinAbs ? { x: p.pinAbs.x, y: p.pinAbs.y } : null,
           cutFrac: p.cutFrac == null ? 0.2 : p.cutFrac,
           c2Rel: p.c2Rel ? { k: p.c2Rel.k, ang: p.c2Rel.ang } : { k: 1 / 3, ang: 0 },
           c2Abs: p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null };
}
/** 保证 pins 至少有 arms 份；臂数变多时新增的臂继承臂 0（否则一开多钉就是几条光溜溜的臂） */
function ensurePins() {
  var n = Math.max(1, Math.round(st.arms || 1));
  if (!Array.isArray(st.pins)) st.pins = [];
  if (!st.pins.length) {
    var p0 = blankPin();
    if (st.pinRel) p0.rel = { rRatio: st.pinRel.rRatio, angDeg: st.pinRel.angDeg || 0 };
    if (st.cutFrac != null) p0.cutFrac = st.cutFrac;
    if (st.c2Rel) p0.c2Rel = { k: st.c2Rel.k, ang: st.c2Rel.ang };
    if (st.c2Abs) p0.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };
    if (st.pinKind === 'abs' && st.pin) p0.pinAbs = { x: st.pin.x, y: st.pin.y };
    st.pins = [p0];
  }
  while (st.pins.length < n) st.pins.push(clonePin(st.pins[0]));
  if (st.pinIdx >= st.pins.length) st.pinIdx = 0;
  return st.pins;
}
/** pins[pinIdx] → 视图字段 */
function loadActivePin() {
  ensurePins();
  var p = st.pins[st.pinIdx];
  if (!p) return;
  st.pinRel = p.rel ? { rRatio: p.rel.rRatio, angDeg: p.rel.angDeg } : null;
  st.cutFrac = p.cutFrac == null ? 0.2 : p.cutFrac;
  st.c2Rel = p.c2Rel ? { k: p.c2Rel.k, ang: p.c2Rel.ang } : { k: 1 / 3, ang: 0 };
  st.c2 = { k: st.c2Rel.k, ang: st.c2Rel.ang };
  st.c2Abs = p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null;
  st.pin = (st.pinKind === 'abs' && p.pinAbs) ? { x: p.pinAbs.x, y: p.pinAbs.y }
                                             : pinFromRel(st.pinRel);
}
/** 视图字段 → pins[pinIdx] */
function saveActivePin() {
  if (st.pinMode === 'none' || !Array.isArray(st.pins) || !st.pins[st.pinIdx]) return;
  var p = st.pins[st.pinIdx];
  if (st.pinRel) p.rel = { rRatio: st.pinRel.rRatio, angDeg: st.pinRel.angDeg || 0 };
  if (st.cutFrac != null) p.cutFrac = st.cutFrac;
  if (st.c2Rel) p.c2Rel = { k: st.c2Rel.k, ang: st.c2Rel.ang };
  if (st.c2Abs) p.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };
  if (st.pinKind === 'abs' && st.pin) p.pinAbs = { x: st.pin.x, y: st.pin.y };
}
/** 调节态里换一条臂来调 */
function switchPinIdx(k) {
  if (k === st.pinIdx) return;
  saveActivePin();
  st.pinIdx = k;
  st.c2Axis = null;
  loadActivePin();
  syncUI(); draw();
}
/** armPoint 的逆：文档坐标 → 臂 0 坐标系 */
function invArmPoint(p, k, n, o) {
  n = Math.max(1, n || 1);
  if (!st.center || !p) return p ? { x: p.x, y: p.y } : null;
  var c = st.center;
  if (st.mirror && n > 1 && (k % 2 === 1)) {
    var psi = (o && o.thetaV != null ? o.thetaV : st.thetaV) + Math.PI / n;
    var q = S.rotPoint(p, -TAU * (k - 1) / n, c.x, c.y);
    return S.mirrorPoint(q, psi, c.x, c.y);
  }
  return S.rotPoint(p, -TAU * k / n, c.x, c.y);
}
/** 第 k 条臂的抓手（文档坐标）：相对钉 = 钉本身，绝对钉 = 切点 E */
function pinHandlePt(k) {
  var n = Math.max(1, Math.round(st.arms || 1));
  var ps = TMP.sol && TMP.sol.pins, tg = ps && ps[k];
  if (!tg || tg.mode !== 'tag') return null;
  return armPoint(st.pinKind === 'abs' ? tg.E : tg.P, k, n, { thetaV: st.thetaV });
}
/** 第 k 条臂的钉（文档坐标）：画图用 */
function pinDocPt(k) {
  var n = Math.max(1, Math.round(st.arms || 1)), o = { thetaV: st.thetaV };
  var ps = TMP.sol && TMP.sol.pins, tg = ps && ps[k];
  if (tg && tg.mode === 'tag') return armPoint(tg.P, k, n, o);
  var p = st.pins && st.pins[k];
  var base = p && p.rel ? pinFromRel(p.rel) : null;
  return base ? armPoint(base, k, n, o) : null;
}
/** 调节态：点到哪条臂的钉（-1 = 没点到） */
function hitAnyPin(d) {
  var n = Math.max(1, Math.round(st.arms || 1));
  var tol = 10 / (view.scale || 1);
  for (var k = 0; k < n; k++) {
    var q = pinHandlePt(k);
    if (q && Math.hypot(d.x - q.x, d.y - q.y) <= tol) return k;
  }
  return -1;
}
/** 相对钉：每次绘制前从参数重建 st.pin，保证「没改螺线 ⇒ 几何不变」 */
function syncPin() {
  if (st.pinMode === 'none') return;
  ensurePins();
  var p = st.pins[st.pinIdx];
  if (!p) return;
  if (st.pinKind === 'rel') {
    if (st.pinRel) p.rel = st.pinRel;
    if (st.cutFrac != null) p.cutFrac = st.cutFrac;
    if (st.c2Rel) p.c2Rel = { k: st.c2Rel.k, ang: st.c2Rel.ang };
    var P = pinFromRel(p.rel);
    if (P) st.pin = P;
  } else if (st.pin) {
    p.pinAbs = { x: st.pin.x, y: st.pin.y };
    if (st.c2Abs) p.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };
  }
}"""

main = sub(main, OLD_SYNC, NEW_SYNC, 'M2 多钉基座')

OLD_OPT = """function pinRatio() {
  // 末端脱轨：钉就是画布上的一个点，形状参数全不动
  if (st.pinMode === 'tag') {
    if (!st.pin) return null;
    st.c2 = { k: st.c2Rel.k, ang: st.c2Rel.ang };
    return { mode: 'tag', x: st.pin.x, y: st.pin.y, cutFrac: st.cutFrac || 0.2,
             c2: st.c2 };
  }
  return null;
}
function makeOpt() {
  if (!st.center) return null;
  var rEnd = st.rEnd, thetaV = st.thetaV;
  if (!rEnd || rEnd < 0.5) return null;
  return {
    family: st.family, cx: st.center.x, cy: st.center.y,
    rEnd: rEnd, thetaV: thetaV, turns: st.turns, growth: st.growth,
    ccw: st.ccw, density: st.density, arms: st.arms, mirror: st.mirror,
    pin: pinRatio()
  };
}"""

NEW_OPT = """function pinRatio() {
  // 末端脱轨：钉就是画布上的一个点，形状参数全不动
  if (st.pinMode !== 'tag' || !st.pin) return null;
  st.c2 = { k: st.c2Rel.k, ang: st.c2Rel.ang };
  return { mode: 'tag', x: st.pin.x, y: st.pin.y, cutFrac: st.cutFrac || 0.2,
           c2: st.c2 };
}
/** 每条臂一份钉输入（臂 0 坐标系）。绝对钉先反变换回臂 0。 */
function pinsForSolve() {
  ensurePins();
  var n = Math.max(1, Math.round(st.arms || 1)), out = [];
  for (var k = 0; k < n; k++) {
    var p = st.pins[k] || st.pins[0];
    if (!p) { out.push(null); continue; }
    var base = null;
    if (st.pinKind === 'abs' && p.pinAbs) base = invArmPoint(p.pinAbs, k, n);
    if (!base) base = pinFromRel(p.rel);
    if (!base) { out.push(null); continue; }
    var c2 = p.c2Rel ? { k: p.c2Rel.k, ang: p.c2Rel.ang } : { k: 1 / 3, ang: 0 };
    out.push({ mode: 'tag', x: base.x, y: base.y,
               cutFrac: p.cutFrac == null ? 0.2 : p.cutFrac, c2: c2 });
  }
  return out;
}
function makeOpt() {
  if (!st.center) return null;
  var rEnd = st.rEnd, thetaV = st.thetaV;
  if (!rEnd || rEnd < 0.5) return null;
  var pins = st.pinMode === 'tag' ? pinsForSolve() : null;
  var idx = (pins && st.pinIdx < pins.length) ? st.pinIdx : 0;
  return {
    family: st.family, cx: st.center.x, cy: st.center.y,
    rEnd: rEnd, thetaV: thetaV, turns: st.turns, growth: st.growth,
    ccw: st.ccw, density: st.density, arms: st.arms, mirror: st.mirror,
    pin: pins ? pins[idx] : null, pins: pins, pinIdx: idx
  };
}"""

main = sub(main, OLD_OPT, NEW_OPT, 'M3 makeOpt')

main = sub(main, """      o.pin = { mode: 'tag', x: tg.P.x, y: tg.P.y, cutFrac: o.pin.cutFrac, c2: { k: k2, ang: a2 } };
      sol = S.solve(o);""",
           """      o.pin = { mode: 'tag', x: tg.P.x, y: tg.P.y, cutFrac: o.pin.cutFrac, c2: { k: k2, ang: a2 } };
      if (o.pins) o.pins[o.pinIdx] = o.pin;      // 只补解当前臂，其余臂的输入原样
      sol = S.solve(o);""",
           'M4 c2 补解')

main = sub(main, """    if (st.pinKind !== 'abs') { st.pinKind = 'abs'; savePinKind(); toast('已吸到参考' + sn.kind + '，这颗钉从此钉死'); }
  }
  if (!st.center || !st.rEnd) { st.pin = { x: P.x, y: P.y }; return; }""",
           """    if (st.pinKind !== 'abs') { st.pinKind = 'abs'; savePinKind(); toast('已吸到参考' + sn.kind + '，这颗钉从此钉死'); }
  }
  // 多钉：光标在文档坐标里，钉数据存在臂 0 坐标系，非臂 0 要先反变换
  var nP = Math.max(1, Math.round(st.arms || 1));
  if (nP > 1 && st.pinIdx > 0 && st.center) {
    P = invArmPoint(P, st.pinIdx, nP, { thetaV: st.thetaV });
  }
  if (!st.center || !st.rEnd) { st.pin = { x: P.x, y: P.y }; return; }""",
           'M5 setPinAt 换算')

main = sub(main, """function applyGrip(d) {
  var g = gripPts();
  if (st.grip === 'p' || !g) { setPinAt(d); }""",
           """function applyGrip(dDoc) {
  var g = gripPts();
  // 抓手点都解在臂 0 坐标系里，光标先变换过去（当前臂是 0 时就是它自己）
  var nA = Math.max(1, Math.round(st.arms || 1));
  var d = (st.pinIdx > 0 && st.center) ? invArmPoint(dDoc, st.pinIdx, nA, { thetaV: st.thetaV }) : dDoc;
  if (st.grip === 'p' || !g) { setPinAt(dDoc); }""",
           'M6 applyGrip 入口')

main = sub(main, """function hitTagGrip(d) {
  var g = gripPts(); if (!g) return null;
  var tol = 9 / (view.scale || 1);""",
           """function hitTagGrip(dDoc) {
  var g = gripPts(); if (!g) return null;
  var nA = Math.max(1, Math.round(st.arms || 1));
  var d = (st.pinIdx > 0 && st.center) ? invArmPoint(dDoc, st.pinIdx, nA, { thetaV: st.thetaV }) : dDoc;
  var tol = 9 / (view.scale || 1);""",
           'M7 hitTagGrip 换算')

OLD_PAINT = """  if (!st.pin) return;
  var ctx = $('cv').getContext('2d');
  // 每一条臂都跟着转（镜像臂走镜像后再转），所以画 n 个钉，而不是只画用户点的那个
  var n = Math.max(1, st.arms);
  for (var k = 0; k < n; k++) {
    var pt = armPoint({ x: st.pin.x, y: st.pin.y }, k, n, o);
    var q = d2s(pt.x, pt.y);
    var main = (k === 0);
    ctx.strokeStyle = main ? '#7ee787' : '#4f8a58';
    ctx.lineWidth = main ? 1.6 : 1.2;
    if (st.pinKind === 'rel') {
      // 相对钉：实心菱形，跟着螺线走
      var rr = main ? 5.5 : 4.2;
      ctx.fillStyle = main ? '#7ee787' : '#4f8a58';
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - rr); ctx.lineTo(q.x + rr, q.y);
      ctx.lineTo(q.x, q.y + rr); ctx.lineTo(q.x - rr, q.y);
      ctx.closePath(); ctx.fill();
    } else {
      // 绝对钉：空心钉头 + 十字，钉在文档坐标上
      cross(ctx, q.x, q.y, main ? 7 : 5, main ? '#7ee787' : '#4f8a58');
      ctx.beginPath(); ctx.arc(q.x, q.y, main ? 4.5 : 3, 0, TAU); ctx.stroke();
    }
  }"""

NEW_PAINT = """  if (!st.pin) return;
  var ctx = $('cv').getContext('2d');
  // 每条臂画自己那份钉（多钉）；当前调节的那条更亮更大，8 色区分臂号
  var n = Math.max(1, Math.round(st.arms || 1));
  for (var k = 0; k < n; k++) {
    var pt = pinDocPt(k);
    if (!pt) continue;
    var q = d2s(pt.x, pt.y);
    var act = (k === st.pinIdx);
    var col = PINCOL[k % PINCOL.length];
    ctx.save();
    ctx.globalAlpha = act ? 1 : 0.5;
    ctx.strokeStyle = col; ctx.fillStyle = col;
    ctx.lineWidth = act ? 1.8 : 1.2;
    if (st.pinKind === 'rel') {
      // 相对钉：实心菱形，跟着螺线走
      var rr = act ? 5.5 : 4.2;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - rr); ctx.lineTo(q.x + rr, q.y);
      ctx.lineTo(q.x, q.y + rr); ctx.lineTo(q.x - rr, q.y);
      ctx.closePath(); ctx.fill();
    } else {
      // 绝对钉：空心钉头 + 十字，钉在文档坐标上
      cross(ctx, q.x, q.y, act ? 7 : 5, col);
      ctx.beginPath(); ctx.arc(q.x, q.y, act ? 4.5 : 3, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }"""

main = sub(main, OLD_PAINT, NEW_PAINT, 'M8 paintPin')

main = sub(main, """  $('lb-pininfo').textContent = st.pinKind === 'abs'
    ? ('绝对钉 · 尾巴 ' + pct + '% 由它解出')
    : ('相对钉 · 末端 ' + pct + '% 已改成贝塞尔');""",
           """  $('lb-pininfo').textContent = (st.pinKind === 'abs' ? '绝对钉' : '相对钉')
    + ' · 第 ' + (st.pinIdx + 1) + '/' + Math.max(1, Math.round(st.arms || 1)) + ' 条'
    + ' · 尾巴 ' + pct + '%';""",
           'M9 状态行')

main = sub(main, """function outerPts() {
  var base = outerPt();
  if (!base) return [];
  var n = Math.max(1, st.arms), o = { thetaV: st.thetaV }, out = [];
  for (var k = 0; k < n; k++) out.push(armPoint({ x: base.x, y: base.y }, k, n, o));
  return out;
}""",
           """function outerPts() {
  var n = Math.max(1, Math.round(st.arms || 1)), out = [];
  for (var k = 0; k < n; k++) {
    var q = pinHandlePt(k);          // 多钉：每条臂各有自己的外端
    if (q) { out.push(q); continue; }
    var b = outerPt();
    if (b) out.push(armPoint({ x: b.x, y: b.y }, k, n, { thetaV: st.thetaV }));
  }
  return out;
}""",
           'M10 outerPts')

main = sub(main, """  var tg = TMP.sol.pin;
  var E = d2s(tg.E.x, tg.E.y), C2 = d2s(tg.C2.x, tg.C2.y), P = d2s(tg.P.x, tg.P.y);
  var on = st.adjust;
  ctx.save();
  // 切点端的 G1 只看一眼：一小段切线刻度（手柄本身不可调，不画抓手）
  var tanS = d2s(tg.E.x + tg.tanE.x * (tg.d / 3), tg.E.y + tg.tanE.y * (tg.d / 3));""",
           """  var tg = TMP.sol.pin;
  // 抓手点解在臂 0 坐标系里，当前臂不是臂 0 时先变换过去
  var nA = Math.max(1, Math.round(st.arms || 1));
  var wq = function (q) {
    var w = armPoint(q, st.pinIdx, nA, { thetaV: st.thetaV });
    return d2s(w.x, w.y);
  };
  var E = wq(tg.E), C2 = wq(tg.C2), P = wq(tg.P);
  var on = st.adjust;
  ctx.save();
  // 切点端的 G1 只看一眼：一小段切线刻度（手柄本身不可调，不画抓手）
  var tanS = wq({ x: tg.E.x + tg.tanE.x * (tg.d / 3), y: tg.E.y + tg.tanE.y * (tg.d / 3) });""",
           'M11 paintTagGrips')

main = sub(main, """  if (st.adjust && st.pinMode !== 'none') {
    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;""",
           """  if (st.adjust && st.pinMode !== 'none') {
    // 先看点到的是哪条臂的钉：不是当前臂就切过去，再重解一次抓手
    var kPin = st.pinMode === 'tag' ? hitAnyPin(d) : -1;
    if (kPin >= 0 && kPin !== st.pinIdx) switchPinIdx(kPin);
    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;""",
           'M12 onDown 选臂')

main = sub(main, """    if (st.adjust) {
      var dd = s2d(e.clientX - r0.left, e.clientY - r0.top);
      var hp = st.pinMode === 'tag' ? hitTagGrip(dd) : null;""",
           """    if (st.adjust) {
      var dd = s2d(e.clientX - r0.left, e.clientY - r0.top);
      var kd = st.pinMode === 'tag' ? hitAnyPin(dd) : -1;
      if (kd >= 0 && kd !== st.pinIdx) switchPinIdx(kd);
      var hp = st.pinMode === 'tag' ? hitTagGrip(dd) : null;""",
           'M13 dblclick 选臂')

main = sub(main, """    // 没有钉：在双击处召唤一个，并直接进调节态
    var d = s2d(e.clientX - r0.left, e.clientY - r0.top);
    st.pinMode = 'tag';
    setPinAt(d);""",
           """    // 没有钉：在双击处召唤一个，并直接进调节态
    var d = s2d(e.clientX - r0.left, e.clientY - r0.top);
    st.pinMode = 'tag';
    st.pins = []; st.pinIdx = 0;      // 重新召唤 = 所有臂都从这一颗钉重新继承
    setPinAt(d);""",
           'M14 召唤重置')

main = sub(main, """      c2: { k: num(st.c2.k, 4), angDeg: num(st.c2.ang * R2D, 2) },
      kind: st.pinKind
    };
  }
  return base;""",
           """      c2: { k: num(st.c2.k, 4), angDeg: num(st.c2.ang * R2D, 2) },
      kind: st.pinKind
    };
    // 0.5.1 多钉：附加字段，旧版读不到就退回上面的 pin，格式仍是 v1
    saveActivePin();
    base.pins = (st.pins || []).slice(0, Math.max(1, Math.round(st.arms || 1))).map(function (q) {
      return { rRatio: num(q.rel ? q.rel.rRatio : 1, 4),
               angDeg: num(q.rel ? q.rel.angDeg : 0, 2),
               cutFrac: num(q.cutFrac == null ? 0.2 : q.cutFrac, 4),
               c2: { k: num(q.c2Rel ? q.c2Rel.k : 1 / 3, 4),
                     angDeg: num((q.c2Rel ? q.c2Rel.ang : 0) * R2D, 2) } };
    });
  }
  return base;""",
           'M15 预设存 pins')

main = sub(main, """    if (!st.center || !st.rEnd) { st.pendingPin = st.pinRel; st.pin = null; }
    else { st.pendingPin = null; var P0 = pinFromRel(st.pinRel); if (P0) st.pin = P0; }""",
           """    if (!st.center || !st.rEnd) { st.pendingPin = st.pinRel; st.pin = null; }
    else { st.pendingPin = null; var P0 = pinFromRel(st.pinRel); if (P0) st.pin = P0; }
    // 0.5.1 多钉：附加字段 pins（旧预设没有，退回单钉）
    st.pins = [];
    st.pinIdx = 0;
    if (p.pins && p.pins.length) {
      st.pins = p.pins.map(function (q) {
        var r = blankPin();
        r.rel = { rRatio: q.rRatio, angDeg: q.angDeg || 0 };
        r.cutFrac = q.cutFrac == null ? 0.2 : q.cutFrac;
        r.c2Rel = q.c2 ? { k: q.c2.k, ang: (q.c2.angDeg || 0) * D2R } : { k: 1 / 3, ang: 0 };
        return r;
      });
    }""",
           'M16 预设读 pins')

main = sub(main, """  zoom: function () { return view.zoom; } };""",
           """  zoom: function () { return view.zoom; },
  switchPinIdx: switchPinIdx, pinHandlePt: pinHandlePt, pinDocPt: pinDocPt,
  invArmPoint: invArmPoint, hitAnyPin: hitAnyPin,
  setPinIdx: function (k) { st.pinIdx = k; loadActivePin(); } };""",
           'M17 __bs 导出')

main = sub(main, "var VER = '0.1.28';", "var VER = '0.5.1';", 'M18 VER')

html, html_crlf = load(HTML)
html = sub(html, "?v=0.1.28", "?v=0.5.1", 'H1 ?v=', count=3)

save(CORE, core, core_crlf)
save(MAIN, main, main_crlf)
save(HTML, html, html_crlf)
print('WRITTEN core=%d main=%d html=%d' % (len(core), len(main), len(html)))
