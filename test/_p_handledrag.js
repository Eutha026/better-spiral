var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st, cv = document.getElementById('cv'), rc = cv.getBoundingClientRect();
function cli(p) { var q = b.d2s(p.x, p.y); return { clientX: Math.round(rc.left + q.x), clientY: Math.round(rc.top + q.y), bubbles: true, cancelable: true }; }
function ev(type, p, extra) { var o = cli(p); for (var k in (extra || {})) o[k] = extra[k]; cv.dispatchEvent(new MouseEvent(type, o)); }
function setup(multi, absAll) {
  st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0;
  st.turns = 3; st.arms = 3; st.mirror = false; st.ccw = false;
  st.pinMode = 'tag'; st.multi = multi; st.pinIdx = 0; st.cutFrac = 0.2; st.adjust = false;
  st.ref = null; st.lastSnap = null;
  var p0 = { x: 260, y: 300 }, h0 = { x: 320, y: 360 };
  st.pins = [];
  var n = multi ? 3 : 1;
  for (var k = 0; k < n; k++) {
    st.pins.push({ pin: b.armPoint(p0, k, 3, { thetaV: 0 }), handle: b.armPoint(h0, k, 3, { thetaV: 0 }), kind: absAll ? 'abs' : 'rel', linked: false });
  }
  b.draw();
}
function dragHandle(k, tag) {
  st.pinIdx = k; b.draw();
  var from = b.handleDoc(k), to = { x: from.x + 60, y: from.y - 30 };
  ev('mousedown', from, { button: 0 });
  var grabbed = b.dragState ? JSON.stringify(b.dragState()) : '(no dragState)';
  ev('mousemove', to, { buttons: 1 });
  b.draw();
  ev('mouseup', to, { button: 0 });
  b.draw();
  var hd = b.handleDoc(k);
  out(tag + ' 臂' + (k + 1) + ' 抓起=' + grabbed + ' 期望=' + to.x.toFixed(2) + ',' + to.y.toFixed(2)
    + ' 实际=' + hd.x.toFixed(2) + ',' + hd.y.toFixed(2)
    + ' 偏差=' + Math.hypot(hd.x - to.x, hd.y - to.y).toFixed(3));
}
setup(false, true); dragHandle(0, '单钉');
setup(true, false); for (var k = 0; k < 3; k++) dragHandle(k, '多钉全相对');
setup(true, true); for (var k = 0; k < 3; k++) dragHandle(k, '多钉全绝对');
// 混合：第 1 颗绝对，第 2/3 相对
setup(true, false); st.pins[0].kind = 'abs'; b.draw();
for (var k2 = 0; k2 < 3; k2++) dragHandle(k2, '混合(1绝2相)');
