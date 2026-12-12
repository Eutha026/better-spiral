
// [ZZ] 纯诊断：绝对钉的手柄四处取值连点三次，看哪一列在转（0.5.29 前的定位手段）
(function () {
  reset();
  var st = bs.st;
  st.center = { x: 0, y: 0 }; st.rEnd = 250; st.thetaV = 0;
  st.turns = 3; st.arms = 3; st.mirror = false;
  st.pinMode = 'tag'; st.multi = true; st.pins = []; st.pinIdx = 0;
  st.pinKind = 'rel'; st.cutFrac = 0.2;
  bs.setPinAt({ x: 300, y: -120 });
  allAbs();
  [0, 1, 2, 0].forEach(function (k) { bs.switchPinIdx(k); bs.draw(); });
  function row(tag) {
    var n = Math.max(1, Math.round(st.arms || 1));
    var parts = [];
    for (var i = 0; i < 3; i++) {
      var q = st.pins[i];
      var c2 = q && q.c2Abs ? q.c2Abs : null;
      var arm = c2 ? bs.armPoint(c2, i, n, { thetaV: st.thetaV }) : null;
      var g = (i === st.pinIdx) ? bs.gripPts() : null;
      parts.push(i + '{abs:' + (c2 ? c2.x.toFixed(1) + ',' + c2.y.toFixed(1) : 'null') +
        ' arm:' + (arm ? arm.x.toFixed(1) + ',' + arm.y.toFixed(1) : 'null') +
        ' grip:' + (g && g.c2 ? g.c2.x.toFixed(1) + ',' + g.c2.y.toFixed(1) : '-') + '}');
    }
    ok('DIAG ' + tag, true, parts.join('  '));
  }
  for (var t = 0; t < 3; t++) {
    bs.switchPinIdx(0); bs.draw();
    bs.setPinKind('abs'); bs.draw();
    row('click' + t);
    bs.setPinKind('rel'); bs.draw();
  }
})();
