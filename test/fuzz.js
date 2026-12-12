/* 不变量模糊测试：只走 ops 驱动层，只读界面量（钉/手柄的文档坐标），不读内部字段。
   用法：页面里自动跑；结果 JSON 用 @@FUZZ@@ … @@END@@ 包裹。 */
(function () {
  var b = window.__bs, o = b && b.ops;
  var out = document.getElementById('out');
  function put(s) { if (out) out.textContent = s; }
  if (!b || !o) { put('NO __bs/ops'); return; }

  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  var R = null;
  function pick(a) { return a[Math.floor(R() * a.length) % a.length]; }
  function rd(a, bb) { return a + (bb - a) * R(); }

  function nArms() { return Math.max(1, Math.round(b.st.arms || 1)); }
  function ptDoc(k) {
    var q = b.pinDocPt(k);
    return q ? { x: +q.x.toFixed(3), y: +q.y.toFixed(3) } : null;
  }
  function hd(k) {
    var s = b.sol(), tg = s && s.pins && s.pins[k];
    if (!tg || !tg.C2) return null;
    var q = b.armPoint(tg.C2, k, nArms(), { thetaV: b.st.thetaV });
    if (!isFinite(q.x) || !isFinite(q.y)) return null;
    return { x: +q.x.toFixed(3), y: +q.y.toFixed(3) };
  }
  function snap() {
    var n = Math.max(1, (b.st.pins && b.st.pins.length) || 1), p = [], h = [];
    for (var k = 0; k < n; k++) { p.push(ptDoc(k)); h.push(hd(k)); }
    return { pins: p, handles: h, center: b.st.center ? { x: b.st.center.x, y: b.st.center.y } : null,
             rEnd: b.st.rEnd, multi: !!b.st.multi, pinIdx: b.st.pinIdx, kinds: kinds() };
  }
  function kinds() {
    var n = Math.max(1, (b.st.pins && b.st.pins.length) || 1), a = [];
    for (var k = 0; k < n; k++) {
      var p = b.st.pins && b.st.pins[k];
      a.push(p ? (p.kind || 'rel') : 'rel');
    }
    return a;
  }
  function d(a, c) { if (!a || !c) return null; return Math.hypot(a.x - c.x, a.y - c.y); }
  function fin(v) { return typeof v === 'number' && isFinite(v); }

  var fails = [], log = [];
  function fail(name, detail) { fails.push({ inv: name, detail: detail }); }

  // 不变量 1：任意两臂的钉不重合、手柄不重合
  function inv1(s, tag) {
    if (!s.multi) return;
    var n = s.pins.length;
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
      if (s.pins[i] && s.pins[j]) {
        var dd = d(s.pins[i], s.pins[j]);
        if (dd != null && dd < 0.05) fail('钉重合', { at: tag, i: i, j: j, dist: dd });
      }
      if (s.handles[i] && s.handles[j]) {
        var dh = d(s.handles[i], s.handles[j]);
        if (dh != null && dh < 0.05) fail('手柄重合', { at: tag, i: i, j: j, dist: dh });
      }
    }
  }
  // 不变量 2：不出 NaN
  function inv2(s, tag) {
    var all = [];
    s.pins.forEach(function (p) { if (p) all.push(p.x, p.y); });
    s.handles.forEach(function (p) { if (p) all.push(p.x, p.y); });
    if (s.rEnd != null) all.push(s.rEnd);
    for (var i = 0; i < all.length; i++) if (!fin(all[i])) { fail('出现 NaN/∞', { at: tag, i: i }); return; }
  }
  // 不变量 3：切主钉前后，每臂的钉/手柄一个数都不许变
  function inv3Switch(k) {
    var a = snap();
    o.switchPin(k);
    var c = snap();
    for (var i = 0; i < a.pins.length; i++) {
      if (d(a.pins[i], c.pins[i]) > 0.01) fail('切主钉后钉动', { arm: i, before: a.pins[i], after: c.pins[i] });
      if (d(a.handles[i], c.handles[i]) > 0.01) fail('切主钉后手柄动', { arm: i, before: a.handles[i], after: c.handles[i] });
    }
  }
  // 不变量 4：半径放大 f 倍，相对钉的 rho 不变、手柄到钉的距离同比；绝对钉一个数都不动
  function inv4Scale(f) {
    if (!b.st.center || !(b.st.rEnd > 0)) return;   // 没有圆心/半径时无从谈比例
    var a = snap();
    var r0 = b.st.rEnd, c0 = b.st.center;
    var before = a.pins.map(function (p, k) {
      return {
        rho: (p && r0) ? Math.hypot(p.x - c0.x, p.y - c0.y) / r0 : null,
        off: (p && a.handles[k]) ? Math.hypot(a.handles[k].x - p.x, a.handles[k].y - p.y) / r0 : null
      };
    });
    o.setRadius(r0 * f);
    var c = snap();
    for (var k = 0; k < c.pins.length; k++) {
      if (a.kinds[k] === 'abs') {
        if (d(a.pins[k], c.pins[k]) > 0.01) fail('绝对钉被缩放带动（钉）', { arm: k, before: a.pins[k], after: c.pins[k] });
        if (d(a.handles[k], c.handles[k]) > 0.01) fail('绝对钉被缩放带动（手柄）', { arm: k });
        continue;
      }
      var p = c.pins[k], r1 = b.st.rEnd, c1 = b.st.center;
      if (p && before[k].rho != null) {
        var rho1 = Math.hypot(p.x - c1.x, p.y - c1.y) / r1;
        if (Math.abs(rho1 - before[k].rho) > 2e-3) fail('相对钉的 rho 变了', { arm: k, was: before[k].rho, now: rho1 });
      }
      if (p && c.handles[k] && before[k].off != null) {
        var off1 = Math.hypot(c.handles[k].x - p.x, c.handles[k].y - p.y) / r1;
        if (Math.abs(off1 - before[k].off) > 2e-3) fail('手柄偏移没同比缩放', { arm: k, was: before[k].off, now: off1 });
      }
    }
    o.setRadius(r0);
  }
  // 不变量 5：单钉刚体 —— 拖钉，手柄相对钉的偏移不变
  function inv5Rigid() {
    var a = snap();
    var p0 = a.pins[0], h0 = a.handles[0];
    if (!p0 || !h0) return;
    var off = { x: h0.x - p0.x, y: h0.y - p0.y };
    var tgt = { x: p0.x + rd(-60, 60), y: p0.y + rd(-60, 60) };
    o.dragPinTo(tgt);
    var c = snap();
    if (!c.pins[0] || !c.handles[0]) { fail('拖钉后读数丢失', { after: c }); return; }
    var off2 = { x: c.handles[0].x - c.pins[0].x, y: c.handles[0].y - c.pins[0].y };
    if (Math.hypot(off2.x - off.x, off2.y - off.y) > 0.5) fail('拖钉时手柄没有刚体跟随', { was: off, now: off2 });
  }

  // ---- 操作池 ----
  var OPS = [
    ['落钉/拖钉', 3, function () { o.dropPin({ x: rd(-300, 300), y: rd(-300, 300) }); o.adjust(true); o.dragPinTo({ x: rd(-320, 320), y: rd(-320, 320) }); }],
    ['拖手柄', 3, function () { o.dragHandleTo({ x: rd(-350, 350), y: rd(-350, 350) }); }],
    ['切绝对', 2, function () { o.setKind('abs'); }],
    ['切相对', 2, function () { o.setKind('rel'); }],
    ['改半径', 2, function () { o.setRadius(Math.max(40, b.st.rEnd * (R() < 0.5 ? 0.6 : 1.6))); }],
    ['改相位', 2, function () { o.setTheta(b.st.thetaV + rd(-40, 40)); }],
    ['改圈数', 1, function () { o.setTurns(2 + Math.floor(R() * 4)); }],
    ['改臂数', 1, function () { o.setArms(2 + Math.floor(R() * 4)); }],
    ['平移圆心', 1, function () {
      var c = b.st.center || { x: 0, y: 0 };
      o.setCenter({ x: c.x + rd(-40, 40), y: c.y + rd(-40, 40) });
    }],
    ['进多钉', 2, function () { var n = nArms(); if (n > 1) o.holdPin(1 + Math.floor(R() * (n - 1))); }],
    ['切主钉', 3, function () { var n = nArms(); if (n > 1) inv3Switch(Math.floor(R() * n)); }],
    ['拆/合联动', 2, function () { var n = nArms(); if (n > 1) o.toggleLink(Math.floor(R() * n)); }],
    ['退出多钉', 1, function () { o.exitMultiPin(); }],
    ['删钉', 1, function () { o.deletePin(); }],
    ['缩放不变式', 2, function () { inv4Scale(R() < 0.5 ? 0.5 : 2); }]
  ];
  var totW = OPS.reduce(function (a, x) { return a + x[1]; }, 0);
  function pickOp() { var v = R() * totW; for (var i = 0; i < OPS.length; i++) { v -= OPS[i][1]; if (v <= 0) return OPS[i]; } return OPS[OPS.length - 1]; }

  function runOne(seed, steps) {
    R = rng(seed);
    o.dropPin({ x: 300, y: -120 }); o.adjust(true);
    if (R() < 0.7) { o.holdPin(1); }
    var seq = [];
    for (var s = 0; s < steps; s++) {
      var op = pickOp();
      var before = fails.length;
      try { op[2](); } catch (e) { fail('操作抛异常', { op: op[0], err: String(e && e.message || e) }); }
      seq.push(op[0]);
      var st = snap();
      inv1(st, op[0] + '#' + s);
      inv2(st, op[0] + '#' + s);
      if (fails.length > before) { fails[fails.length - 1].seed = seed; fails[fails.length - 1].seq = seq.slice(); break; }
      if (fails.length > 40) break;
    }
    return seq;
  }

  var t0 = Date.now();
  var seeds = [12345, 777, 424242, 9001, 31337, 2468, 13579, 86420];
  var done = [];
  for (var i = 0; i < seeds.length; i++) {
    inv5Rigid();
    done.push({ seed: seeds[i], steps: runOne(seeds[i], 60).length });
    // 恢复到干净状态
    try { o.exitMultiPin(); } catch (e) { }
  }
  var res = { seeds: seeds, done: done, fails: fails.slice(0, 40), ms: Date.now() - t0 };
  put('@@FUZZ@@' + JSON.stringify(res) + '@@END@@');
})();
