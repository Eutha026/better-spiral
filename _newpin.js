// ------------------------------------------------------------------ 钉的两种性质
/* 0.10.0-a1（单一真值）：一枚钉在数据里只有一份：
     st.pins[k] = { pin:{x,y}, handle:{x,y}|null, kind:'rel'|'abs', linked:bool }
   pin / handle 一律是**文档坐标**；喂核前用 toArm0 退到臂 0 局部，读回用 toDoc 展开。
   相对 / 绝对只决定一件事：setBody() 改本体时，这颗钉（连同手柄）参不参与刚体变换。
   旧模型里 st.pin / st.pinRel / st.pinAbs / st.pinKind / st.c2Abs / st.c2Off /
   st.c2Rel / st.c2OffR / st.c2OffTh / st.c2 与 pins[k] 里的同名镜像全部删除。 */
var PINCOL = ['#7ee787', '#79c0ff', '#ffb454', '#ff7eb6', '#d2a8ff', '#56d4dd', '#f0883e', '#a5d6ff'];

function armCount() { return Math.max(1, Math.round(st.arms || 1)); }
function toArm0(p, k) { // 文档 → 臂 k 的局部（喂核用）
  if (!p) return null;
  if (!st.multi || !st.center || !(k > 0)) return { x: p.x, y: p.y };
  return invArmPoint(p, k, armCount(), { thetaV: st.thetaV });
}
function toDoc(p, k) { // 臂 k 的局部 → 文档（读核用）
  if (!p) return null;
  if (!st.multi || !st.center || !(k > 0)) return { x: p.x, y: p.y };
  return armPoint(p, k, armCount(), { thetaV: st.thetaV });
}

function blankPin() {
  return { pin: { x: 0, y: 0 }, handle: null, kind: 'rel', linked: true };
}
function clonePin(p) {
  p = p || blankPin();
  return { pin: p.pin ? { x: p.pin.x, y: p.pin.y } : { x: 0, y: 0 },
           handle: p.handle ? { x: p.handle.x, y: p.handle.y } : null,
           kind: p.kind === 'abs' ? 'abs' : 'rel',
           linked: p.linked !== false };
}
/** 每臂一份深拷贝。单钉模式只留一颗；多钉模式补到 armCount() 颗，
 *  新增臂按臂 0 的钉（相对本体）展开 —— 绝不共用对象。 */
function ensurePins() {
  var n = (st.multi && st.pinMode === 'tag') ? armCount() : 1;
  if (!Array.isArray(st.pins)) st.pins = [];
  if (!st.pins.length) st.pins = [blankPin()];
  var src = st.pins[0];
  // 臂 0 局部：源钉可能已经是第 k 臂的文档坐标，但 pins[0] 永远是臂 0 的那一颗
  var L0 = toArm0(src.pin, 0);
  var H0 = src.handle ? toArm0(src.handle, 0) : null;
  if (st.pins.length > n) st.pins.length = n;
  while (st.pins.length < n) {
    var k = st.pins.length;
    var q = clonePin(src);
    q.pin = toDoc(L0, k);
    q.handle = H0 ? toDoc(H0, k) : null;
    q.linked = true;
    st.pins.push(q);
  }
  if (st.pinIdx >= st.pins.length) st.pinIdx = 0;
  return st.pins;
}

/** 切这颗钉的性质（多钉时联动臂一起切）。只改 kind，不碰任何坐标 ——
 *  「切绝对手柄不跳」靠的就是这条：kind 只影响以后 setBody 怎么对待它。 */
function setPinKind(kind, k) {
  kind = kind === 'abs' ? 'abs' : 'rel';
  var i = (k == null) ? (st.pinIdx || 0) : k;
  var p = st.pins && st.pins[i];
  if (!p) return;
  if (p.linked) {
    for (var j = 0; j < st.pins.length; j++) {
      if (st.pins[j] && st.pins[j].linked) st.pins[j].kind = kind;
    }
  } else {
    p.kind = kind;
  }
  syncUI();
}
function kindAt(k) {
  var p = st.pins && st.pins[k];
  return (p && p.kind === 'abs') ? 'abs' : 'rel';
}

/** 拖当前这颗钉：钉与手柄整对平移；联动臂在各自的臂局部里平移同一个 Δ。 */
function moveActivePin(P) {
  if (!P) return;
  var k = st.pinIdx || 0;
  if (!st.pins || !st.pins[k]) { ensurePins(); }
  var p = st.pins[k];
  if (!p) return;
  var old = p.pin ? { x: p.pin.x, y: p.pin.y } : { x: P.x, y: P.y };
  var oldH = p.handle ? { x: p.handle.x, y: p.handle.y } : null;
  var n = armCount();
  var dLX = P.x - old.x, dLY = P.y - old.y;
  if (st.multi && st.center && k > 0) {
    var a0 = invArmPoint(old, k, n, { thetaV: st.thetaV });
    var a1 = invArmPoint(P, k, n, { thetaV: st.thetaV });
    dLX = a1.x - a0.x; dLY = a1.y - a0.y;
  }
  if (st.multi) {
    for (var j = 0; j < st.pins.length; j++) {
      if (j === k) continue;
      var q = st.pins[j];
      if (!q || !q.linked || !q.pin) continue;
      var lq = invArmPoint(q.pin, j, n, { thetaV: st.thetaV });
      q.pin = armPoint({ x: lq.x + dLX, y: lq.y + dLY }, j, n, { thetaV: st.thetaV });
      if (q.handle) {
        var hq = invArmPoint(q.handle, j, n, { thetaV: st.thetaV });
        q.handle = armPoint({ x: hq.x + dLX, y: hq.y + dLY }, j, n, { thetaV: st.thetaV });
      }
    }
  }
  p.pin = { x: P.x, y: P.y };
  if (oldH) p.handle = { x: oldH.x + (P.x - old.x), y: oldH.y + (P.y - old.y) };
}

/** 解一次当前状态（不写 TMP、不画）；给落钉时的切线对齐用。 */
function solveNow() {
  var o = makeOpt();
  if (!o) return null;
  try { return S.solve(o); } catch (e) { return null; }
}
/** 吸在参考曲线上：尾巴在钉处沿切线（核保证 G1），这里只把 C2 摆到 -切线 方向，长度不变。 */
function alignC2(tan) {
  if (!tan || st.pinMode !== 'tag' || !st.pins) return;
  var k = st.pinIdx || 0, p = st.pins[k];
  if (!p) return;
  var sol = solveNow(), tg = sol && ((sol.pins && sol.pins[k]) || sol.pin);
  if (!tg || tg.mode !== 'tag' || !(tg.d > 1e-9)) return;
  var len = p.handle ? Math.hypot(p.handle.x - p.pin.x, p.handle.y - p.pin.y) : tg.d / 3;
  var tl = Math.hypot(tan.x, tan.y);
  if (!(tl > 1e-12)) { alignC2Chord(); return; }
  p.handle = toDoc({ x: tg.P.x - tan.x / tl * len, y: tg.P.y - tan.y / tl * len }, k);
}
/** 没有切线（尖角/中心）：手柄沿弦方向，长度不变。 */
function alignC2Chord() {
  if (st.pinMode !== 'tag' || !st.pins) return;
  var k = st.pinIdx || 0, p = st.pins[k];
  if (!p) return;
  var sol = solveNow(), tg = sol && ((sol.pins && sol.pins[k]) || sol.pin);
  if (!tg || tg.mode !== 'tag' || !(tg.d > 1e-9)) return;
  var len = p.handle ? Math.hypot(p.handle.x - p.pin.x, p.handle.y - p.pin.y) : tg.d / 3;
  var ux = (tg.E.x - tg.P.x) / tg.d, uy = (tg.E.y - tg.P.y) / tg.d;
  p.handle = toDoc({ x: tg.P.x + ux * len, y: tg.P.y + uy * len }, k);
}
/** 双击重合点：长度复位到 d/3，方向取当前切线。 */
function resetC2() {
  if (!st.pins || !st.pins[st.pinIdx || 0]) return;
  var k = st.pinIdx || 0, p = st.pins[k];
  var sol = solveNow(), tg = sol && ((sol.pins && sol.pins[k]) || sol.pin);
  if (!tg || tg.mode !== 'tag' || !(tg.d > 1e-9)) return;
  var len = tg.d / 3;
  var tx = tg.tanE ? tg.tanE.x : 0, ty = tg.tanE ? tg.tanE.y : 0;
  var tl = Math.hypot(tx, ty);
  if (!(tl > 1e-12)) { tx = (tg.E.x - tg.P.x) / tg.d; ty = (tg.E.y - tg.P.y) / tg.d; tl = 1; }
  p.handle = toDoc({ x: tg.P.x - tx / tl * len, y: tg.P.y - ty / tl * len }, k);
  toast('手柄长度已复位成 1/3');
  syncUI(); draw();
}

/** 用户落钉/拖钉：先吸参考，再把整颗钉（和它的手柄）搬过去。 */
function setPinAt(P) {
  if (!P) return;
  st.pendingPin = null;
  var sn = snapPt(P);
  if (sn) P = { x: sn.x, y: sn.y };
  if (!Array.isArray(st.pins) || !st.pins.length) {
    st.pins = [blankPin()]; st.pinIdx = 0;
  }
  ensurePins();
  if (sn) setPinKind('abs');
  moveActivePin(P);
  st.lastSnap = sn ? { x: sn.x, y: sn.y, kind: sn.kind } : null;
  if (sn) {
    var hasTan = !!(sn.tangent && Math.hypot(sn.tangent.x, sn.tangent.y) > 1e-9);
    if (hasTan) alignC2(sn.tangent); else alignC2Chord();
  }
}

/** 当前这颗（或第 k 颗）的手柄，文档坐标；没画过时退回核解出来的 C2，再不行退回钉。 */
function handleDoc(k) {
  k = (k == null) ? (st.pinIdx || 0) : k;
  var p = st.pins && st.pins[k];
  if (!p) return null;
  if (p.handle) return { x: p.handle.x, y: p.handle.y };
  var sol = TMP.sol;
  var tg = sol && (st.multi && sol.pins ? sol.pins[k] : sol.pin);
  if (tg && tg.C2) return toDoc(tg.C2, k);
  return p.pin ? { x: p.pin.x, y: p.pin.y } : null;
}
/** 手柄唯一写入口：直接存文档坐标。 */
function setHandleDoc(P, k) {
  if (!P) return;
  k = (k == null) ? (st.pinIdx || 0) : k;
  if (!st.pins || !st.pins[k]) return;
  st.pins[k].handle = { x: P.x, y: P.y };
}
function setC2(P) { setHandleDoc(P); }

/** 第 k 条臂的钉（文档坐标）。bug3：不再从 sol 退，直接读自己那份数据。 */
function pinDocPt(k) {
  var p = st.pins && st.pins[k];
  return (p && p.pin) ? { x: p.pin.x, y: p.pin.y } : null;
}
/** 第 k 条臂的抓手：相对钉 = 钉本身；绝对钉 = 切点 E。bug1：看这颗自己的 kind。 */
function pinHandlePt(k) {
  var p = st.pins && st.pins[k];
  if (!p || !p.pin) return null;
  var sol = TMP.sol;
  var tg = sol && (st.multi && sol.pins ? sol.pins[k] : sol.pin);
  if (!tg || tg.mode !== 'tag') return { x: p.pin.x, y: p.pin.y };
  if (p.kind === 'abs') return st.multi ? toDoc(tg.E, k) : { x: tg.E.x, y: tg.E.y };
  return { x: p.pin.x, y: p.pin.y };
}
/** 调节态：点到哪条臂的钉（-1 = 没点到）。 */
function hitAnyPin(d) {
  var n = armCount();
  if (!st.multi) n = 1;
  var tol = 10 / ((view.scale || 1) * (view.zoom || 1));
  for (var k = 0; k < n; k++) {
    var q = pinDocPt(k);
    if (q && Math.hypot(d.x - q.x, d.y - q.y) <= tol) return k;
  }
  return -1;
}
function pinDocNow() {
  var p = st.pins && st.pins[st.pinIdx || 0];
  return p && p.pin ? { x: p.pin.x, y: p.pin.y } : null;
}

/** 切臂：只改指针，一个坐标都不换算 —— 切主钉不再跳。 */
function switchPinIdx(k) {
  if (!(k >= 0 && k < st.pins.length)) return;
  if (k === st.pinIdx) return;
  st.pinIdx = k;
  st.c2Axis = null;
  syncUI(); draw();
}

function allPinsLinked() {
  if (!st.multi || !Array.isArray(st.pins) || st.pins.length < 2) return false;
  for (var k = 0; k < st.pins.length; k++) {
    if (!st.pins[k] || st.pins[k].linked !== true) return false;
  }
  return true;
}
/** 退出多钉：只留当前这颗，位置与手柄取它此刻的文档坐标（退出瞬间画面不动）。 */
function exitMultiPin() {
  if (!st.multi) return false;
  var k = st.pinIdx || 0;
  var p = st.pins[k] || st.pins[0];
  var docP = pinDocPt(k);
  var docH = handleDoc(k);
  var one = blankPin();
  if (docP) one.pin = { x: docP.x, y: docP.y };
  if (docH) one.handle = { x: docH.x, y: docH.y };
  one.kind = p ? (p.kind === 'abs' ? 'abs' : 'rel') : 'rel';
  one.linked = true;
  st.multi = false;
  st.pinIdx = 0;
  st.pins = [one];
  syncUI(); draw();
  toast('已回到单钉');
  return true;
}
function pinLinked(k) {
  var p = st.pins && st.pins[k];
  return !!(p && p.linked);
}
/** 长按 = 拆开这颗钉 / 再长按 = 装回对称组。只改 linked 标记与这一颗的坐标。 */
function togglePinLink(k) {
  var n = armCount();
  if (!st.multi) {
    st.pinIdx = (k >= 0 && k < n) ? k : 0;
    st.multi = true;
    ensurePins();
    var p0 = st.pins[st.pinIdx];
    if (p0) p0.linked = false;
    syncUI(); draw();
    toast('第 ' + (st.pinIdx + 1) + ' 颗钉已独立，从现在起只动它自己', 3200);
    return false;
  }
  ensurePins();
  if (!(k >= 0 && k < st.pins.length)) return null;
  var p = st.pins[k];
  if (p.linked) {
    p.linked = false;      // 每臂本来就是深拷贝，拆开不需要复制对象
    syncUI(); draw();
    toast('第 ' + (k + 1) + ' 颗钉已拆开，从现在起只动它自己', 3200);
    return false;
  }
  // 装回对称组：位置取主钉按这条臂展开后的对称点（不是把它留在原地）
  var m = st.pins[st.pinIdx] || st.pins[0];
  if (m && k !== st.pinIdx) {
    var L = toArm0(m.pin, st.pinIdx);
    p.pin = toDoc(L, k);
    if (m.handle) p.handle = toDoc(toArm0(m.handle, st.pinIdx), k);
    else p.handle = null;
    p.kind = m.kind;
  }
  p.linked = true;
  if (allPinsLinked()) { exitMultiPin(); return true; }
  syncUI(); draw();
  toast('第 ' + (k + 1) + ' 颗钉已装回对称组', 3200);
  return true;
}
function deletePinAction() {
  if (st.multi && st.pins.length > 1 && !pinLinked(st.pinIdx)) {
    var kd = st.pinIdx;
    togglePinLink(kd);
    if (st.multi) toast('第 ' + (kd + 1) + ' 条已并回对称组');
    return;
  }
  st.pins = [];
  st.pinMode = 'none';
  st.multi = false;
  st.pinIdx = 0;
  exitAdjust();
  toast('已删除钉');
}

/* ---------------------------------------------------------------- 本体唯一入口
   半径 / 圈数 / 臂数 / 相位 / 镜像 / 圆心（以及曲线族、方向、放大率）只要变，
   一律走 setBody(next)。规则（用户 2026-12-12 定）：
     - 相对钉：记下 (ρ=|pin-center|/rEnd, θ=atan2(...)-thetaV) 与手柄偏移；
       换本体后按同一个 (ρ,θ) 放回；手柄偏移同比缩放后随钉一起转；
     - 绝对钉：pin/handle 一个数都不变。
   除此之外任何地方都不按 kind 分支。 */
function bodySnap() {
  return { center: st.center ? { x: st.center.x, y: st.center.y } : null,
           rEnd: st.rEnd, turns: st.turns, arms: st.arms, thetaV: st.thetaV,
           mirror: !!st.mirror, family: st.family, growth: st.growth, ccw: st.ccw };
}
function bodyInv(p, k, n, b) {
  if (!b.center || !p) return p ? { x: p.x, y: p.y } : null;
  if (b.mirror && n > 1 && (k % 2 === 1)) {
    var psi = (b.thetaV || 0) + Math.PI / n;
    var q = S.rotPoint(p, -TAU * (k - 1) / n, b.center.x, b.center.y);
    return S.mirrorPoint(q, psi, b.center.x, b.center.y);
  }
  return S.rotPoint(p, -TAU * k / n, b.center.x, b.center.y);
}
function bodyFwd(p, k, n, b) {
  if (!b.center || !p) return p ? { x: p.x, y: p.y } : null;
  if (b.mirror && n > 1 && (k % 2 === 1)) {
    var psi = (b.thetaV || 0) + Math.PI / n;
    var q = S.mirrorPoint(p, psi, b.center.x, b.center.y);
    return S.rotPoint(q, TAU * (k - 1) / n, b.center.x, b.center.y);
  }
  return S.rotPoint(p, TAU * k / n, b.center.x, b.center.y);
}
function setBody(next) {
  next = next || {};
  var old = bodySnap();
  var nOld = Math.max(1, Math.round(old.arms || 1));
  var rec = [];
  var hasBody = !!(old.center && old.rEnd > 1e-9);
  if (st.pins) {
    for (var k = 0; k < st.pins.length; k++) {
      var p = st.pins[k];
      if (!p || !p.pin) continue;
      if (p.kind === 'abs') {
        rec.push({ k: k, abs: true,
                   pin: { x: p.pin.x, y: p.pin.y },
                   handle: p.handle ? { x: p.handle.x, y: p.handle.y } : null });
        continue;
      }
      if (!hasBody) {
        rec.push({ k: k, keep: true,
                   pin: { x: p.pin.x, y: p.pin.y },
                   handle: p.handle ? { x: p.handle.x, y: p.handle.y } : null });
        continue;
      }
      var L = bodyInv(p.pin, k, nOld, old);
      var dx = L.x - old.center.x, dy = L.y - old.center.y;
      var hoff = null;
      if (p.handle) {
        var H = bodyInv(p.handle, k, nOld, old);
        hoff = { dx: H.x - L.x, dy: H.y - L.y };
      }
      rec.push({ k: k, abs: false, keep: false,
                 rho: Math.hypot(dx, dy) / old.rEnd,
                 th: Math.atan2(dy, dx) - (old.thetaV || 0),
                 hoff: hoff,
                 pin: { x: p.pin.x, y: p.pin.y },
                 handle: p.handle ? { x: p.handle.x, y: p.handle.y } : null });
    }
  }
  var keys = ['center', 'rEnd', 'turns', 'arms', 'thetaV', 'mirror', 'family', 'growth', 'ccw'];
  for (var i = 0; i < keys.length; i++) {
    if (Object.prototype.hasOwnProperty.call(next, keys[i])) st[keys[i]] = next[keys[i]];
  }
  st.center = st.center ? { x: st.center.x, y: st.center.y } : null;
  st.arms = Math.max(1, Math.round(st.arms || 1));
  var nNew = armCount();
  var newB = bodySnap();
  var newR = st.rEnd || 0, oldR = old.rEnd || 0;
  var kR = (oldR > 1e-9 && newR > 0) ? (newR / oldR) : 1;
  var dTh = (st.thetaV || 0) - (old.thetaV || 0);
  var cT = Math.cos(dTh), sT = Math.sin(dTh);
  for (var r = 0; r < rec.length; r++) {
    var e = rec[r];
    if (e.k >= st.pins.length) continue;
    var q = st.pins[e.k];
    if (!q) continue;
    if (e.abs || e.keep || !newB.center || !(newR > 1e-9)) {
      q.pin = { x: e.pin.x, y: e.pin.y };
      q.handle = e.handle ? { x: e.handle.x, y: e.handle.y } : null;
      continue;
    }
    var ang = e.th + (st.thetaV || 0);
    var Lp = { x: newB.center.x + e.rho * newR * Math.cos(ang),
               y: newB.center.y + e.rho * newR * Math.sin(ang) };
    q.pin = bodyFwd(Lp, e.k, nNew, newB);
    if (e.hoff) {
      var ox = e.hoff.dx * kR, oy = e.hoff.dy * kR;
      var nx = ox * cT - oy * sT, ny = ox * sT + oy * cT;
      q.handle = bodyFwd({ x: Lp.x + nx, y: Lp.y + ny }, e.k, nNew, newB);
    } else {
      q.handle = null;
    }
  }
  if (st.multi) ensurePins();
  else if (st.pins.length > 1) st.pins.length = 1;
  if (st.pinIdx >= st.pins.length) st.pinIdx = 0;
  syncUI(); draw();
}

// ------------------------------------------------------------------ 参数 → 选项
/** 一条臂喂给核的输入：钉与手柄都退到臂 0 局部；cutFrac 全局一份。 */
function pinForSolve(k) {
  var p = st.pins && st.pins[k];
  if (!p || !p.pin) return null;
  var L = toArm0(p.pin, k);
  var H = p.handle ? toArm0(p.handle, k) : null;
  return { mode: 'tag', x: L.x, y: L.y,
           cutFrac: st.cutFrac == null ? 0.2 : st.cutFrac, c2Abs: H };
}
function pinsForSolve() {
  ensurePins();
  var n = armCount(), out = [];
  for (var k = 0; k < n; k++) out.push(pinForSolve(k));
  return out;
}
function makeOpt() {
  if (!st.center) return null;
  var rEnd = st.rEnd, thetaV = st.thetaV;
  if (!rEnd || rEnd < 0.5) return null;
  var multi = !!(st.multi && st.pinMode === 'tag' && st.pins && st.pins.length);
  var pins = multi ? pinsForSolve() : null;
  var idx = pins ? Math.min(st.pinIdx || 0, pins.length - 1) : 0;
  return {
    family: st.family, cx: st.center.x, cy: st.center.y,
    rEnd: rEnd, thetaV: thetaV, turns: st.turns, growth: st.growth,
    ccw: st.ccw, density: st.density, arms: st.arms, mirror: st.mirror,
    pin: pins ? pins[idx] : (st.pins && st.pins[st.pinIdx || 0] ? pinForSolve(st.pinIdx || 0) : null),
    pins: pins, pinIdx: idx
  };
}
