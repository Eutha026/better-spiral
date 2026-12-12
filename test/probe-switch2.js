(function () {
  var b = window.__bs;
  if (!b) { out('NO __bs'); return; }
  var st = b.st;
  function r(v) { return v == null ? 'null' : (v.x.toFixed(2) + ',' + v.y.toFixed(2)); }
  function dump(tag) {
    var sol = b.sol() || {};
    var ps = sol.pins || [];
    var g = b.gripPts();
    out('[' + tag + '] pinIdx=' + st.pinIdx);
    for (var k = 0; k < st.pins.length; k++) {
      var p = st.pins[k] || {};
      var s2 = ps[k];
      out('  k=' + k + ' store.handle=' + r(p.handle) +
          ' handleDoc=' + r(b.handleDoc(k)) +
          ' sol.C2(arm0)=' + r(s2 && s2.C2) +
          ' sol.C2(doc)=' + r(s2 && s2.C2 ? b.toDoc(s2.C2, k) : null) +
          ' pf.c2Abs=' + r(b.pinForSolve(k) && b.pinForSolve(k).c2Abs));
    }
    out('  gripPts.c2(arm0)=' + r(g && g.c2) + ' gripPts.p=' + r(g && g.p));
  }
  b.ops.setRadius(250); b.ops.setCenter({ x: 0, y: 0 });
  b.ops.setArms(3); b.ops.setTurns(3); b.ops.setTheta(0);
  b.ops.dropPin({ x: 300, y: -120 });
  b.ops.holdPin(0); b.ops.holdPin(1); b.ops.holdPin(2);
  b.ops.adjust(true); b.draw();
  dump('build');

  st.pins[0].handle = { x: 100, y: 100 };
  st.pins[1].handle = { x: -200, y: 50 };
  st.pins[2].handle = { x: 30, y: -300 };
  b.draw(); dump('written');

  for (var k = 0; k < 3; k++) { b.ops.switchPin(k); b.draw(); dump('pin=' + k); }
})();
