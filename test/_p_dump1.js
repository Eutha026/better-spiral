var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st;
// 还原用户 dump#1 的状态（全文档坐标）
st.family = 'arch'; st.center = { x: 842.3177876615978, y: -1034.2752531969497 };
st.rEnd = 294.2433175536213; st.thetaV = -11.740846475541318;
st.turns = 3; st.arms = 3; st.mirror = false; st.ccw = false;
st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0;
st.cutFrac = 0.0256;
st.pins = [
  { pin: { x: 869.625879186578, y: -632.346846605384 }, handle: { x: 1046.441378129386, y: -632.346846605384 }, kind: 'abs', linked: false },
  { pin: { x: 416.36326946997997, y: -1118.4203398732323 }, handle: { x: 302.9013244895819, y: -1232.1259631759099 }, kind: 'rel', linked: true },
  { pin: { x: 1131.4271580661139, y: -1356.0049600806592 }, handle: { x: 1044.7283805207876, y: -1491.230341209848 }, kind: 'rel', linked: true }
];
b.draw();
var sol = b.sol();
out('sol keys: ' + (sol ? Object.keys(sol).join(',') : 'null'));
if (sol && sol.pins) out('pin keys: ' + Object.keys(sol.pins[0]).join(','));
function deg(v) { return Math.atan2(v.y, v.x) * 180 / Math.PI; }
function sub(a, c) { return { x: a.x - c.x, y: a.y - c.y }; }
function ang(v) { return deg(v); }
function diff(a, d) { var r = (a - d + 540) % 360 - 180; return r; }
var n = 3;
for (var k = 0; k < n; k++) {
  var p = st.pins[k];
  var s = sol.pins[k];
  var P = b.toDoc(s.P, k), E = b.toDoc(s.E, k), C1 = b.toDoc(s.C1, k), C2 = b.toDoc(s.C2, k);
  var tan = s.tanE ? { x: s.tanE.x, y: s.tanE.y } : null;
  // tanE 是臂 0 局部方向，转文档：加 k*120°
  var tanAng = tan ? (ang(tan) + 120 * k) : null;
  var armRad = ang(sub(p.pin, st.center));
  var hVec = p.handle ? sub(p.handle, p.pin) : null;
  var dep = (tan && C1 && E) ? diff(ang(sub(C1, E)), tanAng) : null;
  out('#' + (k + 1)
    + ' P=' + P.x.toFixed(2) + ',' + P.y.toFixed(2)
    + ' storePin=' + p.pin.x.toFixed(2) + ',' + p.pin.y.toFixed(2)
    + ' dP=' + Math.hypot(P.x - p.pin.x, P.y - p.pin.y).toFixed(3));
  out('   E=' + E.x.toFixed(2) + ',' + E.y.toFixed(2)
    + ' C2=' + C2.x.toFixed(2) + ',' + C2.y.toFixed(2)
    + ' storeH=' + (p.handle ? (p.handle.x.toFixed(2) + ',' + p.handle.y.toFixed(2)) : 'null')
    + ' dH=' + (p.handle ? Math.hypot(C2.x - p.handle.x, C2.y - p.handle.y).toFixed(3) : '-'));
  out('   tanE(doc)=' + (tanAng == null ? 'null' : tanAng.toFixed(2))
    + ' 离开角误差=' + (dep == null ? 'null' : dep.toFixed(2))
    + ' 手柄角=' + (hVec ? ang(hVec).toFixed(2) : 'null')
    + ' 手柄长=' + (hVec ? Math.hypot(hVec.x, hVec.y).toFixed(2) : 'null')
    + ' 钉径向角=' + armRad.toFixed(2)
    + ' 手柄-径向=' + (hVec ? diff(ang(hVec), armRad).toFixed(2) : 'null'));
  out('   P-E=' + (Math.hypot(P.x - E.x, P.y - E.y)).toFixed(2)
    + ' P-C=' + (Math.hypot(P.x - st.center.x, P.y - st.center.y)).toFixed(2)
    + ' E-C=' + (Math.hypot(E.x - st.center.x, E.y - st.center.y)).toFixed(2));
}
