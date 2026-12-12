var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st;
var R = 100, kk = 0.5522847498 * R;
var item = { kind: 'PathItem', label: '参考圆', bounds: [-R, -R, R, R], paths: [{ closed: true, pts: [
  [0, -R, -kk, 0, kk, 0], [R, 0, 0, -kk, 0, kk], [0, R, kk, 0, -kk, 0], [-R, 0, 0, kk, 0, -kk]
] }] };
st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 150; st.thetaV = 0;
st.turns = 2; st.arms = 3; st.mirror = false; st.ccw = false;
st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.cutFrac = 0.1;
st.pins = [
  { pin: { x: 200, y: 300 }, handle: { x: 260, y: 340 }, kind: 'rel', linked: true },
  { pin: null, handle: null, kind: 'rel', linked: true },
  { pin: null, handle: null, kind: 'rel', linked: true }
];
b.setRef({ items: [item] });
b.buildSnap();
b.draw();
function ang(v) { return Math.atan2(v.y, v.x) * 180 / Math.PI; }
function norm(a) { return (a + 540) % 360 - 180; }
b.setPinAt({ x: 1, y: -99 });    // 上锚点：期望切线水平 → 手柄应当水平（0° 或 180°）
b.draw();
var sn = st.lastSnap;
out('lastSnap=' + JSON.stringify(sn && { kind: sn.kind, x: +sn.x.toFixed(3), y: +sn.y.toFixed(3) }));
for (var k = 0; k < 3; k++) {
  var p = st.pins[k];
  if (!p || !p.pin || !p.handle) { out('臂' + (k + 1) + ' 无钉/手柄'); continue; }
  var hv = { x: p.handle.x - p.pin.x, y: p.handle.y - p.pin.y };
  var a = ang(hv);
  out('臂' + (k + 1) + ' pin=' + p.pin.x.toFixed(3) + ',' + p.pin.y.toFixed(3)
    + ' 手柄方向=' + a.toFixed(3) + '  与水平差=' + Math.abs(norm(a)).toFixed(3)
    + '  len=' + Math.hypot(hv.x, hv.y).toFixed(3));
}
var sol = b.sol();
out('sol.pins k=0 P=' + JSON.stringify(sol.pins[0].P) + ' tanE=' + JSON.stringify(sol.pins[0].tanE));
out('toDoc(sol.pins[0].P,0)=' + JSON.stringify(b.toDoc(sol.pins[0].P, 0)));
