var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st;
var R = 100, kk = 0.5522847498 * R;
// 参考：Ai 里一个标准圆（4 锚点，手柄在水平/竖直方向）
var item = { bounds: [-R, -R, R, R], paths: [{ closed: true, pts: [
  [0, -R, -kk, 0, kk, 0],     // 上锚点：切线水平
  [R, 0, 0, -kk, 0, kk],      // 右
  [0, R, kk, 0, -kk, 0],      // 下
  [-R, 0, 0, kk, 0, -kk]      // 左
] }] };
st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 150; st.thetaV = 0;
st.turns = 2; st.arms = 1; st.mirror = false; st.ccw = false;
st.pinMode = 'tag'; st.multi = false; st.pinIdx = 0; st.cutFrac = 0.1;
st.pins = [{ pin: { x: 200, y: 300 }, handle: { x: 260, y: 340 }, kind: 'rel', linked: true }];
b.setRef(item);
b.draw();
function ang(v) { return Math.atan2(v.y, v.x) * 180 / Math.PI; }
function norm(a) { return (a + 540) % 360 - 180; }
function report(tag) {
  var p = st.pins[0];
  var sol = b.sol();
  var tg = sol && ((sol.pins && sol.pins[0]) || sol.pin);
  var hv = { x: p.handle.x - p.pin.x, y: p.handle.y - p.pin.y };
  var Pdoc = b.toDoc(tg.P, 0), Edoc = b.toDoc(tg.E, 0), C2doc = b.toDoc(tg.C2, 0), C1doc = b.toDoc(tg.C1, 0);
  var tanDoc = tg.tanE ? { x: tg.tanE.x, y: tg.tanE.y } : null;
  out(tag + ' 吸到=' + JSON.stringify(st.lastSnap && { kind: st.lastSnap.kind, x: +st.lastSnap.x.toFixed(3), y: +st.lastSnap.y.toFixed(3) }));
  out('   pin=' + p.pin.x.toFixed(3) + ',' + p.pin.y.toFixed(3) + ' handle=' + p.handle.x.toFixed(3) + ',' + p.handle.y.toFixed(3));
  out('   手柄方向(文档)=' + ang(hv).toFixed(3) + '  期望(上锚点切线)=0 或 180   误差=' + Math.abs(norm(ang(hv))).toFixed(3));
  out('   核: P=' + Pdoc.x.toFixed(3) + ',' + Pdoc.y.toFixed(3) + ' E=' + Edoc.x.toFixed(3) + ',' + Edoc.y.toFixed(3));
  out('   C1=' + C1doc.x.toFixed(3) + ',' + C1doc.y.toFixed(3) + ' C2=' + C2doc.x.toFixed(3) + ',' + C2doc.y.toFixed(3)
    + ' tanE=' + (tanDoc ? ang(tanDoc).toFixed(3) : 'null'));
  out('   手柄-核C2 差=' + Math.hypot(p.handle.x - C2doc.x, p.handle.y - C2doc.y).toFixed(3));
}
b.setPinAt({ x: 6, y: -95 });   // 靠近上锚点，应当吸过去
b.draw(); report('上锚点 ');
b.setPinAt({ x: 97, y: 5 });    // 右锚点：切线竖直（90°）
b.draw(); report('右锚点 ');
