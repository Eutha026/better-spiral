var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st, cv = document.getElementById('cv'), rc = cv.getBoundingClientRect();
function cliDoc(p) { var q = b.d2s(p.x, p.y); return { clientX: Math.round(rc.left + q.x), clientY: Math.round(rc.top + q.y), bubbles: true, cancelable: true }; }
function evD(type, p, extra) { var o = cliDoc(p); for (var k in (extra || {})) o[k] = extra[k]; cv.dispatchEvent(new MouseEvent(type, o)); }
function setup(multi, absAll, absFirst) {
  st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0;
  st.turns = 3; st.arms = 3; st.mirror = false; st.ccw = false;
  st.pinMode = 'tag'; st.multi = multi; st.pinIdx = 0; st.cutFrac = 0.2; st.adjust = true;
  st.ref = null; st.lastSnap = null;
  var p0 = { x: 260, y: 300 }, h0 = { x: 320, y: 360 };
  st.pins = [];
  var n = multi ? 3 : 1;
  for (var k = 0; k < n; k++) {
    st.pins.push({ pin: b.armPoint(p0, k, 3, { thetaV: 0 }), handle: b.armPoint(h0, k, 3, { thetaV: 0 }), kind: absAll ? 'abs' : 'rel', linked: false });
  }
  if (absFirst && st.pins[0]) st.pins[0].kind = 'abs';
  b.draw();
}
function dragC2(k, tag) {
  st.pinIdx = k; b.draw();
  var gp = b.gripPts();
  var c2doc = gp && gp.c2 ? b.s2d(gp.c2.x, gp.c2.y) : null;
  if (!c2doc) { out(tag + ' 臂' + (k + 1) + ' 没有 c2 抓手'); return; }
  var to = { x: c2doc.x + 60, y: c2doc.y - 30 };
  evD('mousedown', c2doc, { button: 0 });
  var grabbed = b.dragState ? JSON.stringify(b.dragState()) : '(no)';
  evD('mousemove', to, { buttons: 1 });
  b.draw();
  evD('mouseup', to, { button: 0 });
  b.draw();
  var hd = b.handleDoc(k);
  out(tag + ' 臂' + (k + 1) + ' grabbed=' + grabbed + ' 偏差=' + Math.hypot(hd.x - to.x, hd.y - to.y).toFixed(3)
    + ' 实际=' + hd.x.toFixed(2) + ',' + hd.y.toFixed(2));
}
setup(false, true, false); dragC2(0, '单钉');
setup(true, false, false); for (var k = 0; k < 3; k++) dragC2(k, '多钉全相对');
setup(true, false, true); for (var k = 0; k < 3; k++) dragC2(k, '混合(1绝)');
