var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st, cv = document.getElementById('cv'), rc = cv.getBoundingClientRect();
function cli(p) { var q = b.d2s(p.x, p.y); return { clientX: Math.round(rc.left + q.x), clientY: Math.round(rc.top + q.y), bubbles: true, cancelable: true }; }
function ev(type, p, extra) { var o = cli(p); for (var k in (extra || {})) o[k] = extra[k]; cv.dispatchEvent(new MouseEvent(type, o)); }
var R = 100, kk = 0.5522847498 * R;
function setup() {
  st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0;
  st.turns = 3; st.arms = 3; st.mirror = false; st.ccw = false;
  st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.cutFrac = 0.2; st.adjust = false;
  var p0 = { x: 260, y: 300 }, h0 = { x: 320, y: 360 };
  st.pins = [];
  for (var k = 0; k < 3; k++) {
    st.pins.push({ pin: b.armPoint(p0, k, 3, { thetaV: 0 }), handle: b.armPoint(h0, k, 3, { thetaV: 0 }), kind: (k === 0 ? 'abs' : 'rel'), linked: false });
  }
  b.setRef({ items: [{ kind: 'PathItem', label: '参考圆', bounds: [-R, -R, R, R], paths: [{ closed: true, pts: [
    [0, -R, -kk, 0, kk, 0], [R, 0, 0, -kk, 0, kk], [0, R, kk, 0, -kk, 0], [-R, 0, 0, kk, 0, -kk]] }] }] });
  b.buildSnap(); b.draw();
}
function dragPin(k, from, to, steps) {
  st.pinIdx = k; b.draw();
  var prev = b.handleDoc(k), prevPin = b.pinDocPt(k), worst = 0, worstAt = '', jump = 0, jumpAt = '';
  ev('mousedown', from, { button: 0 });
  for (var i = 1; i <= steps; i++) {
    var t = i / steps, p = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    ev('mousemove', p, { buttons: 1 });
    b.draw();
    var hd = b.handleDoc(k), pd = b.pinDocPt(k);
    var dH = Math.hypot(hd.x - prev.x, hd.y - prev.y), dP = Math.hypot(pd.x - prevPin.x, pd.y - prevPin.y);
    var extra = Math.abs(dH - dP);
    if (extra > worst) { worst = extra; worstAt = '第' + i + '步 dH=' + dH.toFixed(2) + ' dP=' + dP.toFixed(2); }
    if (dH > jump) { jump = dH; jumpAt = '第' + i + '步 ' + dH.toFixed(2); }
    prev = hd; prevPin = pd;
  }
  ev('mouseup', to, { button: 0 });
  b.draw();
  out('臂' + (k + 1) + ' 拖钉 12 步：|dH−dP| 最大 ' + worst.toFixed(3) + ' @' + worstAt + ' ; 单步 dH 最大 ' + jump.toFixed(2) + ' @' + jumpAt);
}
setup(); dragPin(0, { x: 260, y: 300 }, { x: 40, y: -60 }, 12);
setup(); dragPin(1, b.pinDocPt(1), { x: 40, y: -60 }, 12);
setup(); dragPin(2, b.pinDocPt(2), { x: 40, y: -60 }, 12);
