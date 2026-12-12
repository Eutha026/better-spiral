/* 诊断：单钉、adjust 下拖钉，看清 grip 与 cutFrac 到底有没有被写 */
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
  out('after drop: mode=' + st.pinMode + ' adjust=' + st.adjust + ' pins=' + st.pins.length + ' cut=' + st.cutFrac);
  b.ops.adjust(true);
  var p0 = b.pinDocPt(0);
  out('pinDoc=' + p0.x.toFixed(1) + ',' + p0.y.toFixed(1));
  ev('mousedown', p0, { button: 0 });
  out('grip after down=' + st.grip + ' dragMode=' + (b.dragState() && b.dragState().mode));
  ev('mousemove', { x: p0.x - 200, y: p0.y - 40 }, { buttons: 1 });
  out('grip after move=' + st.grip + ' cut=' + (+st.cutFrac).toFixed(3) +
    ' pinsCut=' + (st.pins[0].cutFrac == null ? 'null' : (+st.pins[0].cutFrac).toFixed(3)));
  b.draw();
  var sg = b.sol() && b.sol().pin;
  out('sol.cutFrac=' + (sg ? (+sg.cutFrac).toFixed(3) : '-') + ' cutTheta=' + (sg ? (+sg.cutTheta).toFixed(3) : '-'));
  ev('mouseup', { x: p0.x - 200, y: p0.y - 40 }, { button: 0 }); b.draw();
  out('end cut=' + (+st.cutFrac).toFixed(3) + ' pinCut=' + (+b.pinCut(st.pins[0])).toFixed(3));
})();
