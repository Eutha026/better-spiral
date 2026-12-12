/* 诊断：把脱钉点一点一点往外拖，看 cutTheta 是否出现「跳一整圈」 */
(function () {
  var b = window.__bs;
  if (!b) { out('NO __bs'); return; }
  if (window.__probeDone) return; window.__probeDone = 1;
  var st = b.st, cv = document.getElementById('cv'), rc = cv.getBoundingClientRect();
  function ev(type, p, extra) {
    var q = b.d2s(p.x, p.y);
    var o = { clientX: Math.round(rc.left + q.x), clientY: Math.round(rc.top + q.y), bubbles: true, cancelable: true };
    for (var k in (extra || {})) o[k] = extra[k];
    cv.dispatchEvent(new MouseEvent(type, o));
  }
  st.family = 'arch'; st.center = { x: 0, y: 0 }; st.rEnd = 200; st.thetaV = 0;
  st.turns = 3; st.arms = 1; st.mirror = false; st.ccw = false;
  st.pinMode = 'none'; st.multi = false; st.pinIdx = 0; st.cutFrac = 0.2;
  st.ref = null; st.lastSnap = null; st.pins = []; st.adjust = false; b.draw();
  b.ops.dropPin({ x: 260, y: 60 });
  b.ops.adjust(true); b.draw();
  var gp = b.gripPts() || {};
  if (!gp.e) { out('no E grip'); return; }
  var e0 = gp.e;
  out('start cut=' + (+st.cutFrac).toFixed(3) + ' cutTheta=' + (+(b.sol().pin.cutTheta || 0)).toFixed(3) + ' thetaEnd=' + (+b.sol().thetaEnd).toFixed(3));
  ev('mousedown', e0, { button: 0 });
  var prev = b.sol().pin.cutTheta;
  for (var i = 1; i <= 40; i++) {
    // 沿半径方向一路往外推：从当前位置推到 2.2 倍半径
    var t = i / 40;
    var target = { x: e0.x / Math.max(1e-6, Math.hypot(e0.x, e0.y)) * (200 + 240 * t), y: e0.y / Math.max(1e-6, Math.hypot(e0.x, e0.y)) * (200 + 240 * t) };
    ev('mousemove', target, { buttons: 1 });
    b.draw();
    var sg = b.sol().pin;
    var d = sg.cutTheta - prev;
    var flag = Math.abs(d) > Math.PI ? '  <<< JUMP' : '';
    if (i % 4 === 0 || flag) out('i=' + i + ' cut=' + (+st.cutFrac).toFixed(4) + ' cutTheta=' + (+sg.cutTheta).toFixed(3) + ' d=' + (+d).toFixed(3) + flag);
    if (i <= 3) out('   grip=' + st.grip + ' drag=' + JSON.stringify(b.dragState() && b.dragState().mode) + ' adj=' + st.adjust);
    prev = sg.cutTheta;
  }
  ev('mouseup', { x: 0, y: 440 }, { button: 0 }); b.draw();
})();

