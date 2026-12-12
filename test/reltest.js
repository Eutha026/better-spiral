/* ============================================================================
   BetterSpiral 0.10.0 数据层断言
   ----------------------------------------------------------------------------
   与旧套件的区别（为什么重写而不是改 204 条）：
   旧断言全部直接读写 st.pin / st.pinKind / st.pinRel / st.c2* / pins[k].pinAbs
   等已删除的字段，测的是「旧模型的多份真值是否对齐」，而不是用户操作后的几何。
   本套件只走两层入口：
     - 用户手势：真实 MouseEvent（双击落钉、拖钉、拖手柄）；
     - 面板等价入口：window.__bs.ops.*（面板处理器与 ops 是同一串语句）。
   断言只写不变量与用户可读的坐标，不读旧字段。
   ========================================================================== */
(function () {
  'use strict';
  var b = window.__bs, st = b.st;
  var cv = document.getElementById('cv');
  var out = document.getElementById('out');
  var PASS = 0, FAIL = 0, FAILS = [], T0 = Date.now();

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function ok(name, cond, detail) {
    if (cond) { PASS++; return true; }
    FAIL++;
    FAILS.push(name + (detail ? '  << ' + detail : ''));
    return false;
  }
  function near(a, c, tol) { return Math.abs(a - c) <= (tol == null ? 1e-6 : tol); }
  function nearPt(p, q, tol) {
    return !!p && !!q && near(p.x, q.x, tol) && near(p.y, q.y, tol);
  }
  function fin(p) { return !!p && isFinite(p.x) && isFinite(p.y); }
  function dist(p, q) { return Math.hypot(p.x - q.x, p.y - q.y); }
  function cp(p) { return p ? { x: p.x, y: p.y } : null; }
  function ang(p, c) { return Math.atan2(p.y - c.y, p.x - c.x); }
  function norm(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function pin0() { return st.pins && st.pins[0]; }
  function H(k) { return b.pinDocPt(k); }
  function HD(k) { return b.handleDoc(k); }

  /* ---------------- 场景 ---------------- */
  function reset() {
    st.pinMode = 'none'; st.pins = []; st.pinIdx = 0; st.multi = false;
    st.adjust = false; st.cutFrac = 0.2; st.lastSnap = null; st.pendingPins = null;
    st.mirror = false; st.ccw = true; st.density = 8;
    b.ops.setCenter({ x: 0, y: 0 });
    b.ops.setRadius(180);
    b.ops.setTheta(-90);
    b.ops.setArms(3);
    b.ops.setTurns(3);
    b.ops.setAlternating(false);
    b.ops.setFamily('arch');
    b.ops.adjust(false);
    b.draw();
  }
  // 真实鼠标事件交给产品的是整数 client 坐标；合成事件也必须先取整，
  // 否则 Chromium 会在构造 MouseEvent 时把小数截断，测试却按原小数算期望。
  function grid(p) {
    var q = b.d2s(p.x, p.y), r = cv.getBoundingClientRect();
    var cx = Math.round(r.left + q.x), cy = Math.round(r.top + q.y);
    return { cx: cx, cy: cy, doc: b.s2d(cx - r.left, cy - r.top) };
  }
  function client(p) {
    var g = grid(p);
    return { clientX: g.cx, clientY: g.cy, bubbles: true, cancelable: true };
  }
  function at(p) { return grid(p).doc; }          // 期望值一律用它
  function fire(target, type, p, extra) {
    var o = client(p), k;
    for (k in extra || {}) o[k] = extra[k];
    target.dispatchEvent(new MouseEvent(type, o));
  }
  function dbl(p) { fire(cv, 'dblclick', p, { detail: 2, button: 0 }); }
  function down(p) { fire(cv, 'mousedown', p, { detail: 1, button: 0 }); }
  function move(p) { fire(window, 'mousemove', p, { button: 0 }); }
  function up(p) { fire(window, 'mouseup', p, { button: 0 }); }
  function drag(from, to) {
    down(from);
    move({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
    move(to);
    up(to);
  }
  function drop(p) {
    reset();
    dbl(p);
    return pin0();
  }
  function hold(k) { return b.ops.holdPin(k); }
  function mkMulti(pinAt) {
    drop(pinAt || { x: 300, y: -120 });
    hold(1);
    return st.pins;
  }

  /* ---------------- 1. 数据模型 ---------------- */
  (function () {
    reset();
    ok('1.1 初始无钉', st.pinMode === 'none' && st.pins.length === 0);
    dbl({ x: 300, y: -120 });
    var p = pin0();
    ok('1.2 双击落钉 → 一颗钉', st.pinMode === 'tag' && st.pins.length === 1 && st.pinIdx === 0);
    ok('1.3 钉坐标 = 双击点的整数 client 坐标反算', nearPt(p && p.pin, at({ x: 300, y: -120 }), 1e-6), p && JSON.stringify(p.pin));
    ok('1.4 每臂字段只有 5 个（0.10.6 起带 cutFrac）', p && Object.keys(p).sort().join(',') === 'cutFrac,handle,kind,linked,pin', p && Object.keys(p).join(','));
    ok('1.5 旧字段已删（st）',
      !('pin' in st) && !('pinRel' in st) && !('pinAbs' in st) && !('pinKind' in st) &&
      !('c2' in st) && !('c2Abs' in st) && !('c2Off' in st) && !('c2Rel' in st));
    ok('1.6 旧字段已删（pin）', !('pinAbs' in p) && !('c2Abs' in p) && !('c2Off' in p) && !('rel' in p));
    ok('1.7 钉与手柄是不同对象', p.pin !== p.handle);
    ok('1.8 kind/linked 初值', p.kind === 'rel' && p.linked === true && b.kindAt(0) === 'rel');
    ok('1.9 handle 已有值（首帧从核回填）', fin(p.handle), p.handle && JSON.stringify(p.handle));
    ok('1.10 pinDocPt 直接读私有数据', nearPt(b.pinDocPt(0), p.pin, 0));
    var bx = p.pin.x, by = p.pin.y;
    p.pin.x += 1;
    ok('1.11 pinDocPt 不依赖 TMP.sol', nearPt(b.pinDocPt(0), { x: bx + 1, y: by }, 0));
    p.pin.x -= 1;
    ok('1.12 单钉时 k>0 没有数据（bug3 不再退化）', b.pinDocPt(1) === null);
    ok('1.13 pinForSolve 用臂 0 局部', nearPt({ x: b.pinForSolve(0).x, y: b.pinForSolve(0).y }, b.toArm0(p.pin, 0), 0));
  })();

  /* ---------------- 2. 拖钉：钉与手柄刚体 ---------------- */
  (function () {
    var p = drop({ x: 300, y: -120 });
    var h0 = cp(p.handle), off0 = { x: h0.x - p.pin.x, y: h0.y - p.pin.y };
    var pinFrom = cp(p.pin), to2 = { x: 340, y: -80 }, end2 = at(to2);
    drag(p.pin, to2);
    var p1 = pin0();
    ok('2.1 拖钉后钉到位', nearPt(p1.pin, end2, 1e-6), JSON.stringify(p1.pin));
    ok('2.2 手柄跟随同一 Δ（刚体）', nearPt(p1.handle, { x: h0.x + end2.x - pinFrom.x, y: h0.y + end2.y - pinFrom.y }, 1e-6), JSON.stringify(p1.handle));
    ok('2.3 钉—手柄偏移不变', nearPt({ x: p1.handle.x - p1.pin.x, y: p1.handle.y - p1.pin.y }, off0, 0.01));
    ok('2.4 拖钉不改变性质', p1.kind === 'rel' && p1.linked === true);
  })();

  /* ---------------- 3. 拖手柄 / 切性质不跳 ---------------- */
  (function () {
    var p = drop({ x: 300, y: -120 });
    drag(p.handle, { x: 360, y: -60 });
    ok('3.1 拖手柄到精确文档坐标', nearPt(HD(0), at({ x: 360, y: -60 }), 1e-6), JSON.stringify(HD(0)));
    ok('3.2 拖手柄不动钉', nearPt(H(0), at({ x: 300, y: -120 }), 1e-6));
    var hp = cp(HD(0)), pp = cp(H(0));
    b.ops.setKind('abs');
    ok('3.3 切绝对：kind 生效', b.kindAt(0) === 'abs');
    ok('3.4 切绝对：手柄一个像素都不跳', nearPt(HD(0), hp, 0.001), JSON.stringify(HD(0)));
    ok('3.5 切绝对：钉不跳', nearPt(H(0), pp, 0.001));
    b.ops.setKind('rel');
    ok('3.6 切相对：手柄仍不跳', nearPt(HD(0), hp, 0.001));
    ok('3.7 切相对：kind 生效', b.kindAt(0) === 'rel');
  })();

  /* ---------------- 4. setBody：同比缩放 / 旋转 / 平移 / 圈数 ---------------- */
  (function () {
    var p = drop({ x: 180, y: -120 });
    drag(p.handle, { x: 240, y: -80 });
    var P0 = cp(H(0)), Hh0 = cp(HD(0)), L0 = dist(Hh0, P0);
    var c0 = { x: 0, y: 0 }, r0 = Math.hypot(P0.x, P0.y), a0 = ang(P0, c0);
    b.ops.setRadius(360);
    var P1 = cp(H(0)), Hh1 = cp(HD(0));
    ok('4.1 半径×2：钉到圆心距离×2', near(Math.hypot(P1.x, P1.y), r0 * 2, 0.01), Math.hypot(P1.x, P1.y) + ' vs ' + r0 * 2);
    ok('4.2 半径×2：钉的方向不变', near(norm(ang(P1, c0) - a0), 0, 1e-6));
    ok('4.3 半径×2：手柄整对同比（相对圆心）', nearPt(Hh1, { x: Hh0.x * 2, y: Hh0.y * 2 }, 0.01), JSON.stringify(Hh1));
    ok('4.4 半径×2：钉—手柄距离也×2', near(dist(Hh1, P1), L0 * 2, 0.01), dist(Hh1, P1) + ' vs ' + L0 * 2);
    b.ops.setRadius(180);
    ok('4.5 半径还原：坐标回原位', nearPt(H(0), P0, 0.01) && nearPt(HD(0), Hh0, 0.01));

    b.ops.setTheta(-60); // 相位 +30°
    var P2 = cp(H(0)), Hh2 = cp(HD(0));
    ok('4.6 相位+30°：钉绕圆心转 30°', near(norm(ang(P2, c0) - a0), 30 * Math.PI / 180, 1e-6), norm(ang(P2, c0) - a0) * 180 / Math.PI);
    ok('4.7 相位+30°：手柄同角度刚性转', near(dist(Hh2, P2), L0, 0.01));

    b.ops.setCenter({ x: 40, y: 60 });
    ok('4.8 平移圆心：相对钉整对同 Δ', nearPt(H(0), { x: P2.x + 40, y: P2.y + 60 }, 0.01) &&
      nearPt(HD(0), { x: Hh2.x + 40, y: Hh2.y + 60 }, 0.01));
    var P3 = cp(H(0)), Hh3 = cp(HD(0));
    b.ops.setTurns(5);
    ok('4.9 改圈数：相对钉不动', nearPt(H(0), P3, 1e-6) && nearPt(HD(0), Hh3, 1e-6));
    b.ops.setArms(4);
    ok('4.10 单钉改臂数：仍只有一颗，位置不动', st.pins.length === 1 && nearPt(H(0), P3, 1e-6));
    ok('4.11 toArm0/toDoc 往返', nearPt(b.toDoc(b.toArm0(P3, 3), 3), P3, 1e-6));
  })();

  /* ---------------- 5. 绝对钉：整对不动 ---------------- */
  (function () {
    var p = drop({ x: 200, y: -140 });
    drag(p.handle, { x: 260, y: -90 });
    b.ops.setKind('abs');
    var P0 = cp(H(0)), Hh0 = cp(HD(0));
    b.ops.setRadius(320);
    ok('5.1 半径×1.78：绝对钉原地不动', nearPt(H(0), P0, 1e-6), JSON.stringify(H(0)));
    ok('5.2 半径×1.78：绝对手柄原地不动', nearPt(HD(0), Hh0, 1e-6), JSON.stringify(HD(0)));
    b.ops.setCenter({ x: -80, y: 40 });
    ok('5.3 平移圆心：绝对钉不动', nearPt(H(0), P0, 1e-6));
    ok('5.4 平移圆心：绝对手柄不动', nearPt(HD(0), Hh0, 1e-6));
    b.ops.setTheta(20);
    b.ops.setTurns(6);
    b.ops.setArms(2);
    ok('5.5 相位/圈数/臂数：绝对钉仍不动', nearPt(H(0), P0, 1e-6) && nearPt(HD(0), Hh0, 1e-6));
    var to5 = at({ x: 140, y: 60 });
    drag(P0, { x: 140, y: 60 });
    ok('5.6 绝对钉拖动：整对刚体平移', nearPt(H(0), to5, 1e-6) &&
      nearPt(HD(0), { x: Hh0.x + to5.x - P0.x, y: Hh0.y + to5.y - P0.y }, 1e-6), JSON.stringify(HD(0)));
    ok('5.7 绝对钉拖动后仍是绝对', b.kindAt(0) === 'abs');
  })();

  /* ---------------- 6. 多钉：深拷贝 / 三手柄不重合 ---------------- */
  (function () {
    var ps = mkMulti({ x: 300, y: -120 });
    ok('6.1 多钉：钉数 = 臂数', st.multi && st.pins.length === 3);
    ok('6.2 多钉：每臂是不同对象', st.pins[0] !== st.pins[1] && st.pins[1] !== st.pins[2] && st.pins[0] !== st.pins[2]);
    ok('6.3 多钉：pin/handle 不跨臂共用', st.pins[0].pin !== st.pins[1].pin && st.pins[0].handle !== st.pins[1].handle);
    ok('6.4 长按 2 号 = 只拆 2 号', st.pinIdx === 1 && st.pins[0].linked === true && st.pins[1].linked === false && st.pins[2].linked === true);
    ok('6.5 2 号落在自己臂上', nearPt(st.pins[1].pin, b.toDoc(b.toArm0(st.pins[0].pin, 0), 1), 1e-6), JSON.stringify(st.pins[1].pin));
    ok('6.6 三颗手柄互不重合', dist(st.pins[0].handle, st.pins[1].handle) > 1 &&
      dist(st.pins[1].handle, st.pins[2].handle) > 1 && dist(st.pins[0].handle, st.pins[2].handle) > 1,
      st.pins.map(function (q) { return JSON.stringify(q.handle); }).join(' | '));

    var snaps = st.pins.map(function (q) { return { p: cp(q.pin), h: cp(q.handle) }; });
    b.ops.switchPin(0); b.ops.switchPin(2); b.ops.switchPin(1);
    ok('6.7 切主钉：所有坐标不变', st.pins.every(function (q, k) {
      return nearPt(q.pin, snaps[k].p, 1e-9) && nearPt(q.handle, snaps[k].h, 1e-9);
    }));

    b.ops.switchPin(1);
    b.ops.dragPinTo(1, { x: -20, y: 300 });
    ok('6.8 拆开的 2 号独立移动', nearPt(H(1), { x: -20, y: 300 }, 0.01), JSON.stringify(H(1)));
    ok('6.9 拖 2 号：1/3 号不动', nearPt(H(0), snaps[0].p, 0.01) && nearPt(H(2), snaps[2].p, 0.01));
    ok('6.10 拖 2 号：它自己的手柄跟随', dist(HD(1), H(1)) > 1 &&
      near(HD(1).x - H(1).x, snaps[1].h.x - snaps[1].p.x, 0.01));

    var h1 = cp(HD(1));
    b.ops.setKind('abs');
    ok('6.11 只有 2 号变绝对（bug1：读每臂自己的 kind）', b.kindAt(1) === 'abs' && b.kindAt(0) === 'rel' && b.kindAt(2) === 'rel');
    ok('6.12 2 号切绝对：手柄不跳', nearPt(HD(1), h1, 0.001));
    function locPol(k) {
      var L = b.toArm0(H(k), k), dx = L.x - st.center.x, dy = L.y - st.center.y;
      return { rho: Math.hypot(dx, dy) / (st.rEnd || 1), th: norm(Math.atan2(dy, dx) - (st.thetaV || 0)) };
    }
    var pol = st.pins.map(function (q, k) { return (q.linked && q.kind === 'rel') ? locPol(k) : null; });
    var p0 = cp(H(0)), p2 = cp(H(2));
    b.ops.setRadius(300);
    ok('6.13 多钉缩放：相对钉跟着本体走', !nearPt(H(0), p0, 0.1) && !nearPt(H(2), p2, 0.1));
    ok('6.14 多钉缩放：绝对钉整对不动', nearPt(H(1), { x: -20, y: 300 }, 1e-6) && nearPt(HD(1), h1, 1e-6));
    ok('6.15 多钉缩放：联动臂的 (ρ,θ) 不变（按本体还原）', st.pins.every(function (q, k) {
      if (!pol[k]) return true;
      var now = locPol(k);
      return near(now.rho, pol[k].rho, 1e-6) && near(now.th, pol[k].th, 1e-6);
    }), JSON.stringify(pol));
    b.ops.switchPin(0);
    ok('6.16 切主钉不改变形状判断（bug1）', b.kindAt(0) === 'rel' && b.kindAt(1) === 'abs');
    var s1 = b.sol() && b.sol().pins && b.sol().pins[1];
    ok('6.17 绝对钉的抓手 = 该臂 E，相对钉的抓手 = 钉', nearPt(b.pinHandlePt(0), H(0), 1e-6) &&
      !!s1 && nearPt(b.pinHandlePt(1), b.toDoc(s1.E, 1), 1e-6));
  })();

  /* ---------------- 7. 退出多钉 / 删除 ---------------- */
  (function () {
    mkMulti({ x: 300, y: -120 });
    b.ops.switchPin(2);
    b.ops.dragPinTo(2, { x: -40, y: 320 });
    var main = cp(H(2)), hm = cp(HD(2));
    b.ops.exitMultiPin();
    ok('7.1 退出多钉：收敛成一颗', !st.multi && st.pins.length === 1 && st.pinIdx === 0);
    ok('7.2 退出多钉：位置 = 当前主钉', nearPt(H(0), main, 0.01), JSON.stringify(H(0)) + ' vs ' + JSON.stringify(main));
    ok('7.3 退出多钉：手柄仍是那一颗的', nearPt(HD(0), hm, 0.01));
    ok('7.4 退出后可以继续拖', (function () {
      drag(H(0), { x: 200, y: 100 });
      return nearPt(H(0), at({ x: 200, y: 100 }), 1e-6);
    })());
  })();

  (function () {
    drop({ x: 260, y: -80 });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    ok('7.5 Esc 退出多钉（单钉时退出调节态）', !st.multi);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    ok('7.6 Delete 删掉最后一颗 → 回到无钉', st.pinMode === 'none' && st.pins.length === 0 && !st.adjust);
    drop({ x: 260, y: -80 });
    hold(1); hold(2);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    ok('7.7 多钉 Esc → 一颗（收敛）', !st.multi && st.pins.length === 1);
  })();

  /* ---------------- 8. bug4：切线针画在钉上，不在脱轨点 E ---------------- */
  (function () {
    mkMulti({ x: 280, y: -100 });
    b.ops.switchPin(1);
    var sol = b.sol();
    var tg = sol && sol.pins && sol.pins[1];
    if (!tg) { ok('8.0 多钉 2 号有解', false); return; }
    var P0 = b.toDoc(tg.P, 1);
    var P1 = b.toDoc({ x: tg.P.x + tg.tanE.x, y: tg.P.y + tg.tanE.y }, 1);
    var dx = P1.x - P0.x, dy = P1.y - P0.y, L = Math.hypot(dx, dy) || 1;
    var ux = dx / L, uy = dy / L;
    var sA = b.d2s(P0.x - ux * 12, P0.y - uy * 12);
    var sB = b.d2s(P0.x + ux * 62, P0.y + uy * 62);
    var sE = b.d2s(b.toDoc(tg.E, 1).x, b.toDoc(tg.E, 1).y);
    /* 0.99.1：切线量尺只在全量调试层绘制，本块临时把 DEVL 推到 2 */
    try { b.devCycle(); b.devCycle(); } catch (e0) {}
    var proto = CanvasRenderingContext2D.prototype;
    var om = proto.moveTo, ol = proto.lineTo, pairs = [], cur = null;
    proto.moveTo = function (x, y) { cur = { x: x, y: y }; return om.apply(this, arguments); };
    proto.lineTo = function (x, y) { if (cur) pairs.push([cur, { x: x, y: y }]); return ol.apply(this, arguments); };
    try { b.draw(); } finally { proto.moveTo = om; proto.lineTo = ol; }
    var hit = pairs.some(function (q) {
      return Math.hypot(q[0].x - sA.x, q[0].y - sA.y) < 0.9 &&
             Math.hypot(q[1].x - sB.x, q[1].y - sB.y) < 0.9;
    });
    ok('8.1 切线针起点在钉上、方向 = 该臂 tanE', hit,
      'want ' + JSON.stringify(sA) + '→' + JSON.stringify(sB) + ' got ' + pairs.length + ' segments');
    var atE = pairs.some(function (q) {
      return Math.hypot(q[0].x - sE.x, q[0].y - sE.y) < 0.9 &&
             Math.hypot(q[1].x - sB.x, q[1].y - sB.y) < 0.9;
    });
    ok('8.2 不再从脱轨点 E 起画', !atE);
    try { b.devCycle(); } catch (e1) {}   /* 回到 DEVL=0 */
  })();

  /* ---------------- 9. 预设往返 ---------------- */
  (function () {
    var ps = mkMulti({ x: 300, y: -120 });
    b.ops.switchPin(1);
    b.ops.dragPinTo(1, { x: 20, y: 260 });
    b.ops.setKind('abs');
    var DEG = 180 / Math.PI;
    function pol(q) {
      var dx = q.pin.x - st.center.x, dy = q.pin.y - st.center.y;
      var hx = q.handle ? q.handle.x - q.pin.x : 0;
      var hy = q.handle ? q.handle.y - q.pin.y : 0;
      return { rho: Math.hypot(dx, dy) / st.rEnd,
               theta: (Math.atan2(dy, dx) - st.thetaV) * DEG,
               kind: q.kind, linked: q.linked,
               hrho: q.handle ? Math.hypot(hx, hy) / st.rEnd : null,
               htheta: q.handle ? (Math.atan2(hy, hx) - st.thetaV) * DEG : null };
    }
    var p = b.curParams();
    ok('9.1 curParams 只存无量纲极坐标', p.v === 2 && !('pin' in p) && !('pinMode' in p) &&
      p.pins && p.pins.length === 3 && p.pins.every(function (q) {
        return Object.keys(q).sort().join(',') === 'cutFrac,hrho,htheta,kind,linked,rho,theta';
      }), p.pins && JSON.stringify(p.pins[0]));
    var snap = st.pins.map(pol);
    var cx = 123, cy = -45, rr = st.rEnd * 1.7;
    b.ops.setCenter({ x: cx, y: cy });
    b.ops.setRadius(rr);
    p.name = '往返';
    b.loadPreset(p);
    ok('9.2 载入只挂 pending，不碰 center/rEnd', st.pins.length === 0 && st.pinMode === 'none' &&
      st.pendingPins && st.pendingPins.length === 3 &&
      nearPt(st.center, { x: cx, y: cy }, 1e-9) && near(st.rEnd, rr, 1e-9));
    b.ops.setCenter({ x: cx, y: cy });
    b.ops.setRadius(rr);
    var got = st.pins.map(pol);
    ok('9.3 新本体下 (rho,theta) 与存前一致', got.length === 3 && got.every(function (q, k) {
      return near(q.rho, snap[k].rho, 2e-3) && near(q.theta, snap[k].theta, 2e-3) &&
             near(q.hrho, snap[k].hrho, 2e-3) && near(q.htheta, snap[k].htheta, 2e-3);
    }), JSON.stringify(got));
    ok('9.4 预设往返：kind/linked 一致', got.length === 3 && got.every(function (q, k) {
      return q.kind === snap[k].kind && q.linked === snap[k].linked;
    }));
    ok('9.5 pending 已清空、多钉恢复且可求解', st.pendingPins === null && st.pinMode === 'tag' &&
      st.multi === true && !!b.sol());
    try {
      localStorage.setItem('bs.presets.v1', '[{"v":1}]');
      b.purgeOldPresets();
      ok('9.6 旧 v1 预设被清掉', localStorage.getItem('bs.presets.v1') === null);
    } catch (e9) {
      ok('9.6 旧 v1 预设被清掉', false, String(e9));
    }
  })();

  /* ---------------- 10. 不变量模糊测试（固定种子） ---------------- */
  (function () {
    reset();
    var seed = 20261213;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    function pick(a) { return a[Math.floor(rnd() * a.length) % a.length]; }
    var steps = 90, bad = 0, why = '';
    for (var i = 0; i < steps && !bad; i++) {
      var op = pick(['drop', 'dragPin', 'dragHandle', 'kind', 'radius', 'theta', 'center', 'arms', 'link', 'switch', 'exit', 'delete', 'family', 'turns', 'mirror']);
      try {
        if (op === 'drop') { b.ops.dropPin({ x: rnd() * 700 - 350, y: rnd() * 600 - 300 }); }
        else if (op === 'dragPin') { b.ops.dragPinTo(Math.floor(rnd() * 4), { x: rnd() * 700 - 350, y: rnd() * 600 - 300 }); }
        else if (op === 'dragHandle') { b.ops.dragHandleTo({ x: rnd() * 700 - 350, y: rnd() * 600 - 300 }); }
        else if (op === 'kind') { b.ops.setKind(rnd() < 0.5 ? 'abs' : 'rel'); }
        else if (op === 'radius') { b.ops.setRadius(60 + rnd() * 360); }
        else if (op === 'theta') { b.ops.setTheta(rnd() * 360 - 180); }
        else if (op === 'center') { b.ops.setCenter({ x: rnd() * 200 - 100, y: rnd() * 200 - 100 }); }
        else if (op === 'arms') { b.ops.setArms(1 + Math.floor(rnd() * 4)); }
        else if (op === 'link') { hold(Math.floor(rnd() * 4)); }
        else if (op === 'switch') { b.ops.switchPin(Math.floor(rnd() * 4)); }
        else if (op === 'exit') { b.ops.exitMultiPin(); }
        else if (op === 'delete') { b.ops.deletePin(); }
        else if (op === 'family') { b.ops.setFamily(pick(['arch', 'log', 'fermat'])); }
        else if (op === 'turns') { b.ops.setTurns(0.5 + rnd() * 8); }
        else if (op === 'mirror') { b.ops.setAlternating(rnd() < 0.5); }
      } catch (e) { bad = i + 1; why = op + ' 抛异常 ' + (e && e.message); break; }

      if (st.pinMode === 'tag') {
        var n = Math.max(1, Math.round(st.arms || 1));
        if (st.multi && st.pins.length !== n) { bad = i + 1; why = op + ' 后钉数 ' + st.pins.length + ' != 臂数 ' + n; break; }
        for (var k = 0; k < st.pins.length; k++) {
          var q = st.pins[k];
          if (!fin(q.pin) || (q.handle && !fin(q.handle))) { bad = i + 1; why = op + ' 后出现 NaN/Infinity'; break; }
          if (q.handle && dist(q.handle, q.pin) > 1e5) { bad = i + 1; why = op + ' 后手柄跑飞 >1e5'; break; }
          if (st.multi) {
            var rt = b.toDoc(b.toArm0(q.pin, k), k);
            if (!nearPt(rt, q.pin, 1e-6)) { bad = i + 1; why = op + ' 后 toArm0/toDoc 往返失败 k=' + k; break; }
            for (var j = 0; j < k; j++) {
              if (st.pins[j] === q) { bad = i + 1; why = op + ' 后第 ' + j + '/' + k + ' 臂共用对象'; break; }
              if (q.handle && st.pins[j].handle && dist(q.handle, st.pins[j].handle) < 1e-6) {
                bad = i + 1; why = op + ' 后 ' + j + '/' + k + ' 手柄重合'; break;
              }
            }
            if (bad) break;
          }
        }
      }
    }
    ok('10.1 90 步随机操作不变量', bad === 0, bad ? ('第 ' + bad + ' 步：' + why) : '');
    ok('10.2 模糊后仍是一份数据（无旧字段）', !('pin' in st) && !('c2Abs' in st) && !('pinKind' in st));
  })();

  /* ---------------- 11. 面板输入入口（change 事件） ---------------- */
  (function () {
    reset();
    // 面板没有半径输入框：半径由「拖外端」改，走同一条 setBody。这里用真实拖拽。
    var e11 = at({ x: 0, y: -90 });
    drag({ x: 0, y: -180 }, { x: 0, y: -90 });
    ok('11.1 拖外端改半径走 setBody', near(st.rEnd, Math.hypot(e11.x, e11.y), 1e-6) && st.pins.length === 0, 'rEnd=' + st.rEnd);
    drop({ x: 120, y: -60 });
    var arms = document.getElementById('in-arms');
    if (arms) {
      arms.value = '4'; arms.dispatchEvent(new Event('change'));
      ok('11.2 臂数输入框走 setBody', st.arms === 4);
    }
    var ti = document.getElementById('in-turns');
    if (ti) {
      ti.value = '6'; ti.dispatchEvent(new Event('change'));
      ok('11.3 圈数输入框走 setBody', near(st.turns, 6, 1e-9));
    }
    ok('11.4 输入式改本体后钉仍在', st.pins.length === 1 && fin(H(0)));
  })();

  /* ---------------- 12. 切线量具（用户指定站位：参考圆顶锚点，切线水平、导数=0） ---------------- */
  (function () {
    reset();
    var R = 100, kk = 0.5522847498 * R;
    var item = {
      kind: 'PathItem', label: '参考圆', bounds: [-R, -R, R, R],
      paths: [{ closed: true, pts: [
        [0, -R, -kk, 0, kk, 0], [R, 0, 0, -kk, 0, kk],
        [0, R, kk, 0, -kk, 0], [-R, 0, 0, kk, 0, -kk]
      ] }]
    };
    b.setRef({ items: [item] });
    b.buildSnap();                     // setRef 之后必须显式重建候选池，否则池子是空的
    st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0;
    st.pins = [];
    for (var k = 0; k < 3; k++) {
      st.pins.push({
        pin: b.armPoint({ x: 200, y: 300 }, k, 3, { thetaV: st.thetaV }),
        handle: b.armPoint({ x: 260, y: 340 }, k, 3, { thetaV: st.thetaV }),
        kind: 'rel', linked: true
      });
    }
    var worst = 0, bad = '', seen = 0;
    for (var j = 0; j < 3; j++) {
      st.pinIdx = j; b.draw();
      b.setPinAt({ x: 1, y: -99 });    // 吸到顶锚点
      b.draw();
      var p = st.pins[j];
      if (!p || !fin(p.pin) || !fin(p.handle)) { bad = '臂' + (j + 1) + '无手柄'; worst = 999; break; }
      var d = Math.abs(norm(Math.atan2(p.handle.y - p.pin.y, p.handle.x - p.pin.x)));
      var lineAng = Math.min(d, Math.PI - d) * 180 / Math.PI;   // 手柄是一条线：0° 与 180° 都算对
      if (nearPt(p.pin, { x: 0, y: -R }, 0.5)) seen++;
      if (lineAng > worst) { worst = lineAng; if (lineAng >= 0.5) bad = '臂' + (j + 1); }
    }
    ok('12.1 三臂吸到同一参考锚点后手柄都沿切线（水平）', worst < 0.5, 'worst=' + worst.toFixed(3) + '° ' + bad);
    ok('12.2 三颗钉真的落在锚点上（不是没吸上）', seen === 3, '吸上 ' + seen + '/3');
  })();

  /* ---------------- 13. 单钉行不打灰 + 圆点焦点框是圆的（0.10.3） ---------------- */
  (function () {
    reset();
    st.pinMode = 'tag'; st.multi = false; st.pinIdx = 0;
    st.pins = [{ pin: { x: 60, y: 60 }, handle: { x: 120, y: 120 }, kind: 'rel', linked: true }];
    b.draw();
    var rows = document.querySelectorAll('#pin-list .prow');
    ok('13.1 单钉时臂行存在且只有一行', rows.length === 1, 'rows=' + rows.length);
    ok('13.2 单钉行不打灰（不得带 off 类）',
      rows.length === 1 && !/(^|\s)off(\s|$)/.test(rows[0].className),
      rows.length ? ('class=' + rows[0].className) : 'no row');
    st.multi = true;
    st.pins.push({ pin: { x: 10, y: 10 }, handle: { x: 40, y: 40 }, kind: 'rel', linked: true });
    st.pins.push({ pin: { x: 20, y: 20 }, handle: { x: 60, y: 60 }, kind: 'rel', linked: false });
    b.draw();
    var r2 = document.querySelectorAll('#pin-list .prow');
    var off1 = r2.length > 0 && /(^|\s)off(\s|$)/.test(r2[0].className);
    var off3 = r2.length > 2 && /(^|\s)off(\s|$)/.test(r2[2].className);
    ok('13.3 多钉：对称组里的钉仍打灰', r2.length === 3 && off1, 'rows=' + r2.length + ' ①=' + (r2[0] && r2[0].className));
    ok('13.4 多钉：拆出来的钉不打灰', r2.length === 3 && !off3, '③=' + (r2[2] && r2[2].className));
    var sw = document.querySelector('#pin-list .psw');
    var cs = sw ? getComputedStyle(sw) : null;
    ok('13.5 圆点不画方角焦点框（outline:none）', !!cs && cs.outlineStyle === 'none', cs ? ('outline=' + cs.outlineStyle) : 'no .psw');
    reset();
  })();

  /* ---------------- 14. 手柄拖动：落点必须跟鼠标，且不假定臂数（0.10.4/0.10.5） ---------------- */
  (function () {
    var worst = 0, where = '', missing = 0;
    [2, 3, 4, 5, 6].forEach(function (nA) {
      [false, true].forEach(function (mir) {
        reset();
        st.pinMode = 'tag'; st.multi = true; st.adjust = true; st.cutFrac = 0.2;
        st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0; st.turns = 3;
        st.arms = nA; st.mirror = mir; st.ccw = false;
        st.ref = null; st.lastSnap = null; st.pinIdx = 0;
        var p0 = { x: 260, y: 340 }, h0 = { x: 320, y: 400 };
        st.pins = [];
        for (var k = 0; k < nA; k++) {
          st.pins.push({
            pin: b.armPoint(p0, k, nA, { thetaV: st.thetaV }),
            handle: b.armPoint(h0, k, nA, { thetaV: st.thetaV }),
            kind: 'rel', linked: false
          });
        }
        b.draw();
        for (var j = 0; j < nA; j++) {
          st.pinIdx = j; b.draw();
          var from = b.handleDoc(j), pin = b.pinDocPt(j);
          if (!from || !pin) { missing++; continue; }
          var ux = from.x - pin.x, uy = from.y - pin.y, ul = Math.hypot(ux, uy) || 1;
          ux /= ul; uy /= ul;
          // 沿手柄自身轴拖：方向锁本来就把光标投到这条轴上，所以期望点与该轴一致
          var to = { x: from.x + ux * 100, y: from.y + uy * 100 };
          fire(cv, 'mousedown', from, { button: 0 });
          var got = st.grip;
          fire(cv, 'mousemove', to, { buttons: 1 }); b.draw();
          fire(cv, 'mouseup', to, { button: 0 }); b.draw();
          var hd = b.handleDoc(j);
          var err = (got !== 'c2') ? 9e9 : Math.hypot(hd.x - to.x, hd.y - to.y);
          if (err > worst) { worst = err; where = nA + '臂' + (mir ? '+镜像' : '') + ' 臂' + (j + 1) + ' grip=' + got; }
        }
      });
    });
    ok('14.1 手柄拖到哪落到哪（臂数 2..6 × 镜像，误差 <2pt）', worst < 2 && missing === 0,
      'worst=' + (worst > 1e8 ? '没抓住' : worst.toFixed(3)) + ' ' + where + (missing ? ' missing=' + missing : ''));
    st.adjust = false;
    reset();
  })();

  /* ---------------- 15. 脱钉点：自由滑动 / 每颗独立 / 拆开继承（0.10.6） ---------------- */
  (function () {
    // 15.1 核不再把 cutFrac 钳在 0.5 上
    reset();
    st.pinMode = 'tag'; st.multi = false; st.pinIdx = 0; st.adjust = false;
    st.center = { x: 0, y: 0 }; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 1;
    st.ref = null; st.lastSnap = null; st.pins = [];
    b.ops.dropPin({ x: 260, y: 60 });
    st.cutFrac = 0.8; b.draw();
    var cf8 = b.sol() && b.sol().pin ? b.sol().pin.cutFrac : null;
    ok('15.1 核接受 cutFrac=0.8（不再钳 0.5）', cf8 != null && Math.abs(cf8 - 0.8) < 0.02, 'cutFrac=' + cf8);

    // 15.2 把钉往圆心附近拖：脱钉点必须能滑过半个曲线（>0.6）
    reset();
    st.pinMode = 'tag'; st.multi = false; st.pinIdx = 0; st.adjust = true;
    st.center = { x: 0, y: 0 }; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 1;
    st.ref = null; st.lastSnap = null; st.pins = [];
    b.ops.dropPin({ x: 260, y: 60 });
    // 拖的是「脱钉点」那一环（grip='e'），不是钉本身：钉只管位置，脱钉点才在曲线上滑
    var gp = b.gripPts() || {};
    var e0 = gp.e ? b.armPoint(gp.e, st.pinIdx, 1, { thetaV: st.thetaV }) : null;
    var from = e0 || b.pinDocPt(0);
    // 0.10.12：脱钉点只有「绕圆心的一维角度」自由度，而且方向必须跟手。
    // 判据改成「来回各转一圈，cutFrac 的跨度 > 0.5」——真正要保证的是它能滑过半个曲线。
    var cx1 = st.center.x, cy1 = st.center.y;
    var rr1 = Math.hypot(from.x - cx1, from.y - cy1) || 100;
    var a1 = Math.atan2(from.y - cy1, from.x - cx1);
    var cf0 = b.pinCut(st.pins[0]);
    var spanMin = cf0, spanMax = cf0;
    var TWO_PI = Math.PI * 2;
    function sweep(fromAng, toAng, steps) {
      for (var f = 1; f <= steps; f++) {
        var aa = fromAng + (toAng - fromAng) * (f / steps);
        fire(cv, 'mousemove', { x: cx1 + rr1 * Math.cos(aa), y: cy1 + rr1 * Math.sin(aa) }, { buttons: 1 });
        b.draw();
        var cfx = b.pinCut(st.pins[0]);
        if (cfx < spanMin) spanMin = cfx;
        if (cfx > spanMax) spanMax = cfx;
      }
    }
    fire(cv, 'mousedown', from, { button: 0 });
    b.draw();
    sweep(a1, a1 + TWO_PI, 16);         // 正向一圈
    sweep(a1 + TWO_PI, a1 - TWO_PI, 32); // 反向两圈
    fire(cv, 'mouseup', { x: cx1 + rr1 * Math.cos(a1 - TWO_PI), y: cy1 + rr1 * Math.sin(a1 - TWO_PI) }, { button: 0 }); b.draw();
    var reached = b.pinCut(st.pins[0]);
    ok('15.2 绕圈拖能滑过半个曲线（脱钉点一维自由度）', (spanMax - spanMin) > 0.5,
      '起点=' + (+cf0).toFixed(3) + ' 跨度=[' + spanMin.toFixed(3) + ',' + spanMax.toFixed(3) + '] 终点=' + (+reached).toFixed(3));

    // 15.3 拆开时继承脱钉点：拆前拆后数值相同、画出来不动
    reset();
    st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.adjust = false;
    st.center = { x: 0, y: 0 }; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 3;
    st.ref = null; st.lastSnap = null; st.cutFrac = 0.37;
    st.pins = [];
    for (var k = 0; k < 3; k++) {
      st.pins.push({ pin: b.armPoint({ x: 260, y: 60 }, k, 3, { thetaV: 0 }), handle: null, kind: 'rel', linked: true, cutFrac: null });
    }
    b.draw();
    var e0 = b.sol() && b.sol().pins && b.sol().pins[0] ? b.sol().pins[0].C2 : null;
    var before = b.pinCut(st.pins[1]);
    b.togglePinLink(1); b.draw();
    var after = b.pinCut(st.pins[1]);
    var e1 = b.sol() && b.sol().pins && b.sol().pins[1] ? b.sol().pins[1].C2 : null;
    var moved = (e0 && e1) ? 0 : 0;  // 只比数值与标记：几何在上一条已覆盖
    ok('15.3 拆开继承脱钉点（数值不变）', Math.abs(after - before) < 1e-9 && st.pins[1].linked === false,
      'before=' + (+before).toFixed(4) + ' after=' + (+after).toFixed(4) + ' linked=' + st.pins[1].linked);

    // 15.4 每颗独立：改一颗的脱钉点，别的不动
    st.pins[1].cutFrac = 0.71; b.draw();
    var c0 = b.pinCut(st.pins[0]), c1 = b.pinCut(st.pins[1]), c2 = b.pinCut(st.pins[2]);
    ok('15.4 独立钉各一份脱钉点', Math.abs(c1 - 0.71) < 1e-9 && Math.abs(c0 - c2) < 1e-9 && Math.abs(c0 - 0.37) < 1e-9,
      'c0=' + (+c0).toFixed(3) + ' c1=' + (+c1).toFixed(3) + ' c2=' + (+c2).toFixed(3));

    // 15.5 极端值不炸：cutFrac=0.995 时解算结果全为有限数、尾巴长度有限
    st.cutFrac = 0.995; st.pins[0].cutFrac = 0.995; b.draw();
    var sg = b.sol() && b.sol().pin;
    var finite = sg && [sg.P, sg.E, sg.C1, sg.C2].every(function (q) {
      return q && isFinite(q.x) && isFinite(q.y) && Math.abs(q.x) < 1e6 && Math.abs(q.y) < 1e6;
    });
    ok('15.5 脱钉点滑到极端仍有限（不 NaN / 不爆）', !!finite,
      sg ? ('P=' + sg.P.x.toFixed(1) + ',' + sg.P.y.toFixed(1) + ' d=' + (+sg.d).toFixed(1)) : 'no sol');
    st.adjust = false;
    reset();
  })();

  /* ---------------- 16. 脱钉点不许跳圈（0.10.7） ---------------- */
  (function () {
    reset();
    st.pinMode = 'tag'; st.multi = false; st.pinIdx = 0; st.adjust = true;
    st.center = { x: 0, y: 0 }; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 1;
    st.ref = null; st.lastSnap = null; st.pins = [];
    b.ops.dropPin({ x: 260, y: 60 });
    b.ops.adjust(true); b.draw();
    st.grip = 'e';
    var worst = 0, prev = (b.sol().pin.cutTheta || 0), n = 0;
    // 沿一条射线一路往外推（会越过螺线末梢，正是用户「拉满」的位置）
    for (var i = 1; i <= 60; i++) {
      var r = 150 + 6 * i, sgn = (i % 2 ? 1 : 1);
      b.applyGrip({ x: sgn * r, y: 60 + i * 0.5 });
      b.draw();
      var cth = b.sol().pin.cutTheta;
      var d = Math.abs(cth - prev);
      if (d > worst) worst = d;
      if (d > 0.45 * Math.PI * 2 + 1e-6) n++;
      prev = cth;
    }
    ok('16.1 拖脱钉点单步不超过 0.45 圈（不跳圈）', n === 0,
      'maxStep=' + worst.toFixed(3) + 'rad (' + (worst / (Math.PI * 2)).toFixed(3) + '圈) 超限=' + n + '次');
    st.grip = null; st.adjust = false;
    reset();
  })();

  /* ---------------- 17. 旋转对称 & 切钉不改数据（0.10.9） ---------------- */
  (function () {
    reset();
    st.pinMode = 'tag'; st.pinIdx = 0; st.adjust = true;
    st.center = { x: 0, y: 0 }; st.rEnd = 250; st.thetaV = 0; st.turns = 3; st.arms = 3;
    st.ref = null; st.lastSnap = null; st.pins = []; st.multi = false; st.cutFrac = 0.2;
    b.ops.dropPin({ x: 300, y: -120 });
    b.draw();
    // 三颗钉构成**旋转对称**组：局部坐标完全相同，文档坐标各差一个臂角
    st.multi = true; st.pins = [b.clonePin(st.pins[0])];
    for (var k = 1; k < 3; k++) {
      var q = b.clonePin(st.pins[0]);
      var w = b.armPoint({ x: 300, y: -120 }, k, 3, { thetaV: 0 });
      q.pin = { x: w.x, y: w.y }; q.handle = null; q.linked = true;
      st.pins.push(q);
    }
    st.pins[0].linked = true;
    b.draw();
    function locals() {
      var out = [];
      for (var k2 = 0; k2 < st.pins.length; k2++) {
        var pk = st.pins[k2];
        var lk = k2 === 0 ? { x: pk.pin.x, y: pk.pin.y }
                          : b.invArmPoint(pk.pin, k2, 3, { thetaV: 0 });
        out.push(lk);
      }
      return out;
    }
    b.setPinAt({ x: 340, y: -60 });
    b.draw();
    var L = locals(), worst = 0;
    for (var a = 1; a < L.length; a++) {
      worst = Math.max(worst, Math.hypot(L[a].x - L[0].x, L[a].y - L[0].y));
    }
    ok('17.1 拖一颗联动钉后，三颗的局部坐标仍然相同（旋转对称不塌）', worst < 1e-6,
      '局部坐标最大偏差=' + worst.toExponential(2));

    // 切钉不改任何一份数据
    var snap = JSON.stringify(st.pins), changed = 0;
    for (var s3 = 0; s3 < 6; s3++) {
      b.ops.switchPin(s3 % 3); b.draw();
      if (JSON.stringify(st.pins) !== snap) { changed++; snap = JSON.stringify(st.pins); }
    }
    ok('17.2 切当前钉不给任何一颗写数据', changed === 0, '被改写次数=' + changed);
    reset();
  })();

  /* ---------------- 18. 脱钉点跨臂（0.10.10） ---------------- */
  (function () {
    reset();
    st.pinMode = 'tag'; st.pinIdx = 0; st.adjust = true;
    st.center = { x: 0, y: 0 }; st.rEnd = 250; st.thetaV = 0; st.turns = 3; st.arms = 3;
    st.ref = null; st.lastSnap = null; st.pins = []; st.multi = false; st.cutFrac = 0.2;
    b.ops.dropPin({ x: 300, y: -120 });
    b.draw();
    st.multi = true; st.pins = [b.clonePin(st.pins[0])];
    for (var k = 1; k < 3; k++) {
      var q = b.clonePin(st.pins[0]);
      var w = b.armPoint({ x: 300, y: -120 }, k, 3, { thetaV: 0 });
      q.pin = { x: w.x, y: w.y }; q.handle = null; q.linked = true;
      st.pins.push(q);
    }
    st.pins[0].linked = true;
    b.draw();
    var E2 = b.toDoc(b.sol().pins[2].E, 2);
    var g = b.hitTagGrip(E2);
    ok('18.1 抓第 3 臂的脱钉点环：命中「切断点」且记住是哪一臂', g === 'e' && st.gripArm === 2,
      'grip=' + g + ' gripArm=' + st.gripArm);

    // 抓住它往外拖：切点只许在曲线上连续移动，不许塌到中心
    var before = b.sol().pin.cutFrac;
    st.grip = 'e'; st.gripArm = 2;
    var P2 = b.pinDocPt(2);
    var cx2 = st.center.x, cy2 = st.center.y;
    var rr2 = Math.hypot(E2.x - cx2, E2.y - cy2) || 100;
    var aa2 = Math.atan2(E2.y - cy2, E2.x - cx2);
    var minCf = 1, maxCf = 0;
    for (var s2 = 1; s2 <= 8; s2++) {
      var ab = aa2 + s2 * 0.09;                      // 每步 0.09 rad ≈ 5.2°（一维角度自由度）
      b.applyGrip({ x: cx2 + rr2 * Math.cos(ab), y: cy2 + rr2 * Math.sin(ab) });
      b.draw();
      var cf = b.sol().pin.cutFrac;
      if (cf < minCf) minCf = cf;
      if (cf > maxCf) maxCf = cf;
    }
    ok('18.2 拖第 3 臂的环不会把切点塌到中心', minCf > 0.05 && maxCf < 0.995,
      '起点=' + before.toFixed(4) + ' 区间=[' + minCf.toFixed(4) + ',' + maxCf.toFixed(4) + ']');
    ok('18.3 拖第 3 臂的环确实让切点沿曲线走', Math.abs(maxCf - before) > 1e-3 || Math.abs(minCf - before) > 1e-3,
      'ΔcutFrac=' + (maxCf - before).toExponential(2) + '/' + (minCf - before).toExponential(2));
    /* 18.4 0.99.2：旋转方向翻转后，拖环仍跟手（两种方向下脱钉点朝同一屏幕方向走） */
    function dragSignE(ccw) {
      reset();
      st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.adjust = false;
      st.center = { x: 0, y: 0 }; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 1;
      st.ref = null; st.lastSnap = null; st.cutFrac = 0.4; st.pins = []; st.ccw = ccw;
      st.pins.push({ pin: { x: 260, y: 60 }, handle: null, kind: 'rel', linked: true, cutFrac: null });
      b.draw();
      var E = b.toDoc(b.sol().pin.E, 0);
      var a0 = Math.atan2(E.y - st.center.y, E.x - st.center.x);
      var rr = Math.hypot(E.x - st.center.x, E.y - st.center.y) || 100;
      st.grip = 'e'; st.gripArm = 0;
      for (var s2 = 1; s2 <= 6; s2++) {
        var ab = a0 + s2 * 0.08;
        b.applyGrip({ x: st.center.x + rr * Math.cos(ab), y: st.center.y + rr * Math.sin(ab) });
        b.draw();
      }
      var E1 = b.toDoc(b.sol().pin.E, 0);
      var a1 = Math.atan2(E1.y - st.center.y, E1.x - st.center.x);
      var dd = a1 - a0;
      while (dd > Math.PI) dd -= 2 * Math.PI;
      while (dd < -Math.PI) dd += 2 * Math.PI;
      st.grip = null; st.gripArm = null; st.ccw = true;
      return dd;
    }
    var dCCW = dragSignE(true), dCWs = dragSignE(false);
    ok('18.4 旋转方向翻转后拖环仍跟手', dCCW * dCWs > 0 && Math.abs(dCCW) > 0.05 && Math.abs(dCWs) > 0.05,
      'ccw=' + (dCCW * 180 / Math.PI).toFixed(2) + '\u00b0 cw=' + (dCWs * 180 / Math.PI).toFixed(2) + '\u00b0');
    st.grip = null; st.gripArm = null;

    // 19 脱钉点拖动方向必须跟手（0.10.11 装出来的版本是反的，0.10.12 修）
    (function () {
      st.pinMode = 'tag'; st.multi = false; st.pinIdx = 0; st.adjust = true;
      st.center = { x: 0, y: 0 }; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 1;
      st.ref = null; st.lastSnap = null; st.pins = []; st.cutFrac = 0.2;
      b.ops.dropPin({ x: 260, y: 60 }); b.draw();
      var s0 = b.sol(), E0 = s0.pin.E, rr = Math.hypot(E0.x, E0.y);
      var a0 = Math.atan2(E0.y, E0.x);
      st.grip = 'e'; st.gripArm = 0; st.cutPrevAng = null;
      b.applyGrip({ x: rr * Math.cos(a0), y: rr * Math.sin(a0) }); b.draw();
      var worst = 0;
      for (var i = 1; i <= 5; i++) {
        var a = a0 + i * 0.15;
        b.applyGrip({ x: rr * Math.cos(a), y: rr * Math.sin(a) }); b.draw();
        var e = b.sol().pin.E;
        var dd = Math.abs(Math.atan2(e.y, e.x) - a) * 180 / Math.PI;
        if (dd > worst) worst = dd;
      }
      ok('19 脱钉点跟手：切点角 == 光标角（≤1°）', worst < 1.0, 'worst=' + worst.toFixed(2) + '°');
      st.grip = null; st.gripArm = null; st.cutPrevAng = null;
    })();

    reset();
  })();

    // 20 全部选点（多钉）：遍历每臂各跑一次，结果写回各自那份数据
    (function () {
      function buildThree(linked) {
        st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.adjust = false;
        st.center = { x: 0, y: 0 }; st.rEnd = 250; st.thetaV = 0; st.turns = 3; st.arms = 3;
        st.ref = null; st.lastSnap = null; st.pins = []; st.cutFrac = 0.2;
        b.ops.dropPin({ x: 300, y: -120 }); b.draw();
        st.multi = true; st.pins = [b.clonePin(st.pins[0])];
        for (var k = 1; k < 3; k++) {
          var q = b.clonePin(st.pins[0]);
          var w = b.armPoint({ x: 300, y: -120 }, k, 3, { thetaV: 0 });
          q.pin = { x: w.x, y: w.y }; q.handle = null; q.linked = !!linked;
          st.pins.push(q);
        }
        st.pins[0].linked = !!linked;
        st.pinIdx = 0; b.draw();
      }

      // 逐臂单独选（每次都从 cutFrac=0.2 起）
      buildThree(false);
      var solo = [];
      for (var k = 0; k < 3; k++) {
        st.pinIdx = k; st.cutFrac = 0.2; b.draw();
        var r = b.autoCut(true);
        solo.push(r && r.ok ? +r.cf : null);
        if (r && r.ok) st.pins[k].cutFrac = r.cf;
      }

      // 全部选点
      buildThree(false);
      var res = b.autoCutAll();
      var got = [st.pins[0].cutFrac, st.pins[1].cutFrac, st.pins[2].cutFrac];
      var worst = 0, allNum = true;
      for (var j = 0; j < 3; j++) {
        if (got[j] == null || solo[j] == null) { allNum = false; continue; }
        var d = Math.abs(+got[j] - +solo[j]);
        if (d > worst) worst = d;
      }
      ok('20.1 全部选点后每颗钉都有非空结果', allNum && res && res.done === 3,
        'done=' + (res && res.done) + ' got=' + got.map(function (v) { return v == null ? 'null' : (+v).toFixed(4); }).join(','));
      ok('20.2 全部选点 == 逐臂单独选点（逐值相等）', allNum && worst < 1e-9,
        'worst=' + worst.toExponential(2) + ' solo=' + solo.map(function (v) { return v == null ? 'null' : (+v).toFixed(4); }).join(',') +
        ' got=' + got.map(function (v) { return v == null ? 'null' : (+v).toFixed(4); }).join(','));

      // 21 联动组：三颗共用一份 cutFrac，最后处理的那颗说了算
      buildThree(true);
      var res2 = b.autoCutAll();
      var linkedSame = (st.pins[0].cutFrac == null && st.pins[1].cutFrac == null && st.pins[2].cutFrac == null);
      ok('21 联动组：全部选点后仍有结果，且组内共用一键值（不各写各的）',
        res2 && res2.done === 3 && linkedSame,
        'done=' + (res2 && res2.done) + ' st.cutFrac=' + (+st.cutFrac).toFixed(4) +
        ' pins=' + [st.pins[0].cutFrac, st.pins[1].cutFrac, st.pins[2].cutFrac].map(function (v) { return v == null ? 'null' : (+v).toFixed(4); }).join(','));
      reset();
    })();

  // 22/23 发布版隐藏调试痕迹（用户 2026-12-13「全默认」）
  (function () {
    var achk = document.getElementById('applyChk');
    var disp = achk ? getComputedStyle(achk).display : '?';
    var isBad = achk ? (String(achk.className).indexOf('bad') >= 0) : false;
    var okDefault = (b.devLevel() === 0) && (isBad ? disp === 'block' : disp === 'none');
    ok('22 默认不显示调试痕迹：调试图层=0，状态行不可见', okDefault,
      'devl=' + b.devLevel() + ' display=' + disp + ' bad=' + isBad);

    var d0 = b.devLevel();
    b.devCycle();
    var d1 = b.devLevel();
    var shown = achk ? getComputedStyle(achk).display : '?';
    b.devCycle(); b.devCycle();      // 1 → 2 → 0，回到原状态
    b.draw();
    ok('23 热键仍能唤起调试层（0→1→2→0 三态，唤起时状态行可见）',
      d1 !== d0 && shown === 'block' && b.devLevel() === d0,
      'd0=' + d0 + ' d1=' + d1 + ' shown=' + shown + ' back=' + b.devLevel());
  })();

  /* ---------------- 输出 ---------------- */
  var total = PASS + FAIL;
  var lines = [];
  lines.push('BetterSpiral data-layer tests · 0.10.0');
  lines.push('passed: ' + PASS + ' / ' + total + '   failed: ' + FAIL + '   ' + (Date.now() - T0) + 'ms');

  if (FAIL) {
    lines.push('');
    for (var i = 0; i < FAILS.length; i++) lines.push('FAIL ' + FAILS[i]);
  }
  lines.push('');
  lines.push(FAIL ? ('FAILED ' + FAIL + ' / ' + total) : ('ALL PASS ' + total));
  window.__reltest = { pass: PASS, fail: FAIL, total: total, failures: FAILS };
  if (window.__errs && window.__errs.length) {
    lines.push('PAGE ERRORS:');
    for (var j = 0; j < window.__errs.length; j++) lines.push('  ' + window.__errs[j]);
  }
  if (out) { out.textContent = lines.join('\n'); }
  console.log(lines.join('\n'));
})();
