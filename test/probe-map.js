// 探针：cutFrac ↔ θ 的往返映射到底有没有反
var b = window.__bs, st = b.state || b.st;
function L(s){ out(s); }
try {
  st.pinMode = 'tag'; st.multi = false; st.pinIdx = 0; st.adjust = true;
  st.center = {x:0,y:0}; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 1;
  st.ref = null; st.lastSnap = null; st.pins = []; st.cutFrac = 0.2;
  b.ops.dropPin({x:260, y:60});
  b.draw();
  var sol = b.sol();
  var thEnd = sol.thetaEnd;
  L('thetaEnd=' + thEnd.toFixed(4));
  var S = window.__bs.S || window.__spiralCore;
  L('S 可用=' + !!S);
  if (S && S.cutFracAtTheta) {
    [0.2, 0.4, 0.6, 0.8, 0.95].forEach(function (u) {
      var th = thEnd * u;
      L('θ=' + th.toFixed(3) + ' → cutFracAtTheta=' + S.cutFracAtTheta(sol, th).toFixed(4));
    });
  }
  // 反向：设 cutFrac 后，core 解出来的 cutTheta 是多少
  [0.1, 0.3, 0.5, 0.7, 0.9].forEach(function (f) {
    st.cutFrac = f;
    b.draw();
    var s2 = b.sol();
    L('cutFrac=' + f + ' → cutTheta=' + (s2.pin && s2.pin.cutTheta != null ? s2.pin.cutTheta.toFixed(4) : 'null'));
  });
} catch (e) { L('EXC ' + (e && e.message || e)); }
