/* 偏移量化探针：固定场景下，逐项测「手柄相对钉的角度」与「实际落点/鼠标点」的误差（度/pt）。
   输出 @@ ... @@ 之间的一张表，任何 ≥10° 或 ≥2pt 的项都标 <<< 。 */
var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st, cv = document.getElementById('cv'), rc = cv.getBoundingClientRect();
var rows = [];
function ev(type, p, extra) {
  var q = b.d2s(p.x, p.y);
  var o = { clientX: Math.round(rc.left + q.x), clientY: Math.round(rc.top + q.y), bubbles: true, cancelable: true };
  for (var k in (extra || {})) o[k] = extra[k];
  cv.dispatchEvent(new MouseEvent(type, o));
}
function angOf(v) { return Math.atan2(v.y, v.x) * 180 / Math.PI; }
function hAngle(k) {
  var p = b.pinDocPt(k), h = b.handleDoc(k);
  return angOf({ x: h.x - p.x, y: h.y - p.y });
}
function norm180(a) { a = ((a % 180) + 180) % 180; return Math.min(a, 180 - a); }
function setup(kind0) {
  st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0;
  st.turns = 3; st.arms = 3; st.mirror = false; st.ccw = false;
  st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.cutFrac = 0.2; st.adjust = true;
  st.ref = null; st.lastSnap = null;
  var p0 = { x: 260, y: 300 }, h0 = { x: 320, y: 360 };
  st.pins = [];
  for (var k = 0; k < 3; k++) {
    st.pins.push({
      pin: b.armPoint(p0, k, 3, { thetaV: 0 }), handle: b.armPoint(h0, k, 3, { thetaV: 0 }),
      kind: (kind0 === 'abs' && k === 0) ? 'abs' : (kind0 === 'absAll' ? 'abs' : 'rel'), linked: false
    });
  }
  b.draw();
}
function row(name, k, errDeg, errPt, extra) {
  var flag = (errDeg >= 10 || errPt >= 2) ? '  <<<' : '';
  rows.push(name + ' 臂' + (k + 1) + '  角度差=' + errDeg.toFixed(2) + '°  落点差=' + errPt.toFixed(2) + 'pt' + (extra ? '  ' + extra : '') + flag);
}

// ---- A. 切当前钉：角度是否变化（「顺位循环」就在这项里现形）
['rel', 'absAll', 'abs'].forEach(function (mode) {
  setup(mode);
  var base = [hAngle(0), hAngle(1), hAngle(2)];
  var worst = 0, where = '';
  for (var t = 0; t < 3; t++) {
    st.pinIdx = t; b.draw();
    for (var k = 0; k < 3; k++) {
      var d = norm180(hAngle(k) - base[k]);
      if (d > worst) { worst = d; where = '切到臂' + (t + 1) + ' 时臂' + (k + 1) + '动了'; }
    }
  }
  row('A 切当前钉(' + mode + ')', 1, worst, 0, where);
  st.pinIdx = 0; b.draw();
});

// ---- B. 拖钉：落点跟随、角度不变
['rel', 'absAll', 'abs'].forEach(function (mode) {
  setup(mode);
  for (var k = 0; k < 3; k++) {
    st.pinIdx = k; b.draw();
    var p0 = b.pinDocPt(k), h0 = b.handleDoc(k), a0 = hAngle(k);
    var to = { x: p0.x + 70, y: p0.y - 40 };
    ev('mousedown', p0, { button: 0 }); ev('mousemove', to, { buttons: 1 }); b.draw(); ev('mouseup', to, { button: 0 }); b.draw();
    var p1 = b.pinDocPt(k), h1 = b.handleDoc(k);
    var dh = { x: h1.x - h0.x, y: h1.y - h0.y }, dp = { x: p1.x - p0.x, y: p1.y - p0.y };
    row('B 拖钉(' + mode + ')', k, norm180(hAngle(k) - a0), Math.hypot(dh.x - dp.x, dh.y - dp.y),
      '钉移位=' + Math.hypot(dp.x, dp.y).toFixed(1));
  }
});

// ---- C. 拖手柄：落点跟鼠标（沿轴拖，避开方向锁）
['rel', 'absAll'].forEach(function (mode) {
  setup(mode);
  for (var k = 0; k < 3; k++) {
    st.pinIdx = k; b.draw();
    var h0 = b.handleDoc(k), p0 = b.pinDocPt(k);
    var ux = h0.x - p0.x, uy = h0.y - p0.y, ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    var to = { x: h0.x + ux * 100, y: h0.y + uy * 100 };
    ev('mousedown', h0, { button: 0 });
    var g = st.grip;
    ev('mousemove', to, { buttons: 1 }); b.draw(); ev('mouseup', to, { button: 0 }); b.draw();
    var h1 = b.handleDoc(k);
    row('C 拖手柄(' + mode + ')', k, 0, Math.hypot(h1.x - to.x, h1.y - to.y), 'grip=' + g);
  }
});

// ---- D. 切性质：角度该保持不变
setup('rel');
for (var k2 = 0; k2 < 3; k2++) {
  st.pinIdx = k2; b.draw();
  var a0 = hAngle(k2), h0 = b.handleDoc(k2);
  b.ops.setKind ? b.ops.setKind('abs') : b.setKind('abs');
  b.draw();
  var a1 = hAngle(k2), h1 = b.handleDoc(k2);
  row('D 切性质 相对→绝对', k2, norm180(a1 - a0), Math.hypot(h1.x - h0.x, h1.y - h0.y));
  (b.ops.setKind ? b.ops.setKind('rel') : b.setKind('rel')); b.draw();
}
// (tpl 自己包 @@)
for (var i = 0; i < rows.length; i++) out(rows[i]);
// (tpl 自己包 @@)
