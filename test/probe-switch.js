(function () {
  var b = window.__bs;
  if (!b) { out('NO __bs'); return; }
  var st = b.st;
  function r(v) { return v == null ? 'null' : (v.x.toFixed(2) + ',' + v.y.toFixed(2)); }
  function snap(tag) {
    var a = [];
    for (var k = 0; k < st.pins.length; k++) {
      var p = st.pins[k] || {};
      a.push('S' + k + ' pin=' + r(p.pin) + ' handle=' + r(p.handle) + ' kind=' + p.kind + ' linked=' + p.linked);
    }
    var dr = [];
    for (var k2 = 0; k2 < st.pins.length; k2++) {
      var hd = b.pinHandlePt ? b.pinHandlePt(k2) : null;
      dr.push('drawH' + k2 + '=' + r(hd));
    }
    out('[' + tag + '] pinIdx=' + st.pinIdx + ' multi=' + st.multi);
    a.forEach(function (s) { out('  ' + s); });
    out('  ' + dr.join(' | '));
  }
  // 建 3 钉
  b.ops.setRadius(250); b.ops.setCenter({ x: 0, y: 0 });
  b.ops.setArms(3); b.ops.setTurns(3); b.ops.setTheta(0);
  b.ops.dropPin({ x: 300, y: -120 });
  b.ops.holdPin(0); b.ops.holdPin(1); b.ops.holdPin(2);
  b.ops.adjust(true); b.draw();
  snap('after build');

  // 给每颗钉一个可辨认的手柄位置（直接写 store，绕开拖拽）
  st.pins[0].handle = { x: 100, y: 100 };
  st.pins[1].handle = { x: -200, y: 50 };
  st.pins[2].handle = { x: 30, y: -300 };
  b.draw(); snap('handles written');

  // 逐个切当前钉，看 store 与画出来的 C2
  [0, 1, 2, 0, 1, 2].forEach(function (k) {
    b.ops.switchPin(k); b.draw();
    snap('switch->' + k);
  });
})();

