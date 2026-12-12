var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st;
function P(p) { return p ? (p.x.toFixed(3) + ',' + p.y.toFixed(3)) : 'null'; }
function ang(v) { return Math.atan2(v.y, v.x) * 180 / Math.PI; }
var R = 100, kk = 0.5522847498 * R;
var item = { kind: 'PathItem', label: '参考圆', bounds: [-R, -R, R, R], paths: [{ closed: true, pts: [
  [0, -R, -kk, 0, kk, 0], [R, 0, 0, -kk, 0, kk], [0, R, kk, 0, -kk, 0], [-R, 0, 0, kk, 0, -kk]
] }] };
st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0;
st.turns = 3; st.arms = 3; st.mirror = false; st.ccw = false;
st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.cutFrac = 0.2;
var p0 = { x: 260, y: 300 }, h0 = { x: 320, y: 360 };
st.pins = [];
for (var k = 0; k < 3; k++) {
  st.pins.push({
    pin: b.armPoint(p0, k, 3, { thetaV: st.thetaV }),
    handle: b.armPoint(h0, k, 3, { thetaV: st.thetaV }),
    kind: (k === 0 ? 'abs' : 'rel'), linked: false
  });
}
b.setRef({ items: [item] });
b.buildSnap();
b.draw();

function snap(tag) {
  var s = [];
  for (var k = 0; k < 3; k++) {
    var pd = b.pinDocPt(k), hd = b.handleDoc(k);
    var v = { x: hd.x - pd.x, y: hd.y - pd.y };
    s.push('臂' + (k + 1) + ' pin=' + P(pd) + ' handle=' + P(hd) + ' len=' + Math.hypot(v.x, v.y).toFixed(2) + ' ang=' + ang(v).toFixed(2) + '°');
  }
  out(tag);
  for (var i = 0; i < s.length; i++) out('   ' + s[i]);
}
snap('== 混合态初始（1 绝对 + 2 相对）');
st.pinIdx = 0; b.draw();
b.setPinAt({ x: 3, y: -97 });        // 拖第 1 颗到参考圆的顶锚点
b.draw();
snap('== 第 1 颗拖到顶锚点之后');
var tg = b.sol().pins[0];
out('   sol P=' + P(tg.P) + ' E=' + P(tg.E) + ' C2=' + P(tg.C2) + ' tanE=' + P(tg.tanE));
// 再拖第二颗到同一锚点
st.pinIdx = 1; b.draw();
b.setPinAt({ x: 3, y: -97 }); b.draw();
snap('== 第 2 颗也拖到顶锚点之后');
