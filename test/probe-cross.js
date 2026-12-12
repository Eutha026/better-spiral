(function () {
  var b = window.__bs, st = b.st;
  function r(v) { return v == null ? 'null' : (v.x.toFixed(1) + ',' + v.y.toFixed(1)); }
  b.ops.setRadius(250); b.ops.setCenter({ x: 0, y: 0 });
  b.ops.setArms(3); b.ops.setTurns(3); b.ops.setTheta(0);
  b.ops.dropPin({ x: 300, y: -120 });
  b.draw();
  st.multi = true; st.pins = [b.clonePin(st.pins[0])];
  for (var k = 1; k < 3; k++) {
    var q = b.clonePin(st.pins[0]);
    var w = b.armPoint({ x: 300, y: -120 }, k, 3, { thetaV: 0 });
    q.pin = { x: w.x, y: w.y }; q.handle = null; q.linked = true;
    st.pins.push(q);
  }
  st.pins[0].linked = true;
  b.ops.adjust(true); b.draw();

  var Ep = [];
  for (var i = 0; i < 3; i++) {
    var E0 = b.sol().pins[i].E;
    Ep.push(b.toDoc(E0, i));
  }
  out('cutFrac 初值=' + b.sol().pin.cutFrac.toFixed(4));
  out('三臂 E(doc)=' + Ep.map(r).join(' | '));

  // 抓第 3 臂的环（当前钉仍是 1 号），沿它的臂方向往外拖 3 步
  var hit = b.hitTagGrip(Ep[2]);
  out('命中第3臂环 → grip=' + hit + ' gripArm=' + st.gripArm);
  st.grip = hit;
  var P3 = b.pinDocPt(2), E3 = Ep[2];
  var ux = (E3.x - P3.x), uy = (E3.y - P3.y), ul = Math.hypot(ux, uy); ux /= ul; uy /= ul;
  for (var s = 1; s <= 3; s++) {
    var pt = { x: E3.x + ux * s * 30, y: E3.y + uy * s * 30 };
    st.gripArm = 2;
    b.applyGrip(pt);
    b.draw();
    out('  拖第3臂环 第' + s + '步 cutFrac=' + b.sol().pin.cutFrac.toFixed(4) +
        ' 三臂E=' + [0, 1, 2].map(function (j) { return r(b.toDoc(b.sol().pins[j].E, j)); }).join(' | '));
  }
  st.grip = null; st.gripArm = null;
})();

