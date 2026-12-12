var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st;
function d(a, c) { return (a && c) ? { x: c.x - a.x, y: c.y - a.y } : null; }
function f(v) { return v ? ('(' + v.x.toFixed(2) + ',' + v.y.toFixed(2) + ') d=' + Math.hypot(v.x, v.y).toFixed(2)) : 'null'; }
function state() {
  var s = [];
  for (var k = 0; k < 3; k++) s.push({ pin: b.pinDocPt(k), hd: b.handleDoc(k) });
  return s;
}
function cmp(tag, a) {
  var c = state(), msg = [];
  for (var k = 0; k < 3; k++) {
    msg.push('臂' + (k + 1) + ' dPin=' + f(d(a[k].pin, c[k].pin)) + ' dHd=' + f(d(a[k].hd, c[k].hd)));
  }
  out(tag);
  for (var i = 0; i < msg.length; i++) out('   ' + msg[i]);
}
function setup(kindAbs) {
  st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0;
  st.turns = 3; st.arms = 3; st.mirror = false; st.ccw = false;
  st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.cutFrac = 0.2;
  var p0 = { x: 260, y: 300 }, h0 = { x: 320, y: 360 };
  st.pins = [];
  for (var k = 0; k < 3; k++) {
    st.pins.push({
      pin: b.armPoint(p0, k, 3, { thetaV: 0 }), handle: b.armPoint(h0, k, 3, { thetaV: 0 }),
      kind: (kindAbs && k === 0) ? 'abs' : 'rel', linked: false
    });
  }
  st.ref = null; st.lastSnap = null;
  b.draw();
}
// 1) 混合态：拖第 1 颗（绝对）钉 +80,-40
setup(true);
var a = state();
b.setPinAt({ x: a[0].pin.x + 80, y: a[0].pin.y - 40 });
b.draw();
cmp('== 混合态：拖第 1 颗(绝)钉 +80,-40', a);
// 2) 混合态：拖第 2 颗（相对）钉 +80,-40
setup(true);
st.pinIdx = 1; b.draw();
a = state();
b.setPinAt({ x: a[1].pin.x + 80, y: a[1].pin.y - 40 });
b.draw();
cmp('== 混合态：拖第 2 颗(相对)钉 +80,-40', a);
// 3) 混合态：切当前钉
setup(true);
a = state();
st.pinIdx = 2; b.draw();
cmp('== 混合态：只切当前钉到 3', a);
// 4) 混合态：把第 2 颗从相对切成绝对
setup(true);
st.pinIdx = 1; b.draw();
a = state();
b.ops.setKind ? b.ops.setKind('abs') : b.setKind('abs');
b.draw();
cmp('== 混合态：第 2 颗 rel → abs', a);
