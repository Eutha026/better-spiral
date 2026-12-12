/* 定向：4 臂、真实入口，第 4 颗拖钉前后各量的全量读数 */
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
  function P(t, v) { out(t + ' = ' + (v && v.x != null ? '(' + v.x.toFixed(2) + ',' + v.y.toFixed(2) + ')' : String(v))); }
  st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0;
  st.turns = 3; st.arms = 4; st.mirror = false; st.ccw = false;
  st.pinMode = 'none'; st.multi = false; st.pinIdx = 0; st.cutFrac = 0.2; st.adjust = false;
  st.ref = null; st.lastSnap = null; st.pins = []; b.draw();
  b.ops.dropPin({ x: 260, y: 300 });
  b.ops.holdPin(0); b.ops.holdPin(1); b.ops.holdPin(2); b.draw();
  out('pins=' + st.pins.length + ' arms=' + st.arms + ' multi=' + st.multi);
  for (var k = 0; k < st.pins.length; k++) {
    var q = st.pins[k];
    out('pin[' + k + '] kind=' + q.kind + ' linked=' + q.linked +
      ' pin=' + (q.pin ? '(' + q.pin.x.toFixed(1) + ',' + q.pin.y.toFixed(1) + ')' : 'null') +
      ' handle=' + (q.handle ? '(' + q.handle.x.toFixed(1) + ',' + q.handle.y.toFixed(1) + ')' : 'null'));
  }
  var kk = st.pins.length - 1;
  b.ops.switchPin(kk); st.adjust = true; b.draw();
  P('doc 钉', b.pinDocPt(kk)); P('doc 手柄', b.handleDoc(kk));
  var sol = b.sol();
  if (sol && sol.pins) { P('sol[' + kk + '].P', sol.pins[kk].P); P('sol[' + kk + '].C2', sol.pins[kk].C2); }
  var p0 = b.pinDocPt(kk), h0 = b.handleDoc(kk);
  var to = { x: p0.x + 60, y: p0.y + 25 };
  ev('mousedown', p0, { button: 0 });
  out('grip=' + st.grip + ' mode=' + (b.dragState() && b.dragState().mode));
  ev('mousemove', to, { buttons: 1 }); b.draw(); ev('mouseup', to, { button: 0 }); b.draw();
  P('mouse 目标', to); P('doc 钉 后', b.pinDocPt(kk)); P('doc 手柄 后', b.handleDoc(kk));
  sol = b.sol();
  if (sol && sol.pins) { P('sol[' + kk + '].P 后', sol.pins[kk].P); P('sol[' + kk + '].C2 后', sol.pins[kk].C2); }
  out('钉位移=' + (Math.hypot(b.pinDocPt(kk).x - p0.x, b.pinDocPt(kk).y - p0.y)).toFixed(2) +
    ' 手柄位移=' + (Math.hypot(b.handleDoc(kk).x - h0.x, b.handleDoc(kk).y - h0.y)).toFixed(2));
})();
