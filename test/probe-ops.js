/* 走真实入口（ops）再量：长按进入多钉、加钉、切性质，然后逐臂测 画-存 / 拖钉 / 拖手柄。
   不假定臂数：3 和 4 臂各跑一遍；含 1 颗绝对钉（非 0 号位）。 */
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
  function ang(v) { return Math.atan2(v.y, v.x) * 180 / Math.PI; }
  function dAng(a1, a2) { var d = ((a1 - a2) % 180 + 180) % 180; return Math.min(d, 180 - d); }
  function hAng(k) { var p = b.pinDocPt(k), h = b.handleDoc(k); return ang({ x: h.x - p.x, y: h.y - p.y }); }
  function base(arms) {
    st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0;
    st.turns = 3; st.arms = arms; st.mirror = false; st.ccw = false;
    st.pinMode = 'none'; st.multi = false; st.pinIdx = 0; st.cutFrac = 0.2; st.adjust = false;
    st.ref = null; st.lastSnap = null; st.pins = [];
    b.draw();
    // 双击画布召唤钉（真实入口）
    ev('dblclick', { x: 260, y: 300 });
  }
  var worst = 0, where = '';
  function take(tag, k, ePt, eDeg) {
    if (ePt > 2 || eDeg >= 10) out(tag + ' 臂' + (k + 1) + '  点差=' + ePt.toFixed(2) + 'pt 角差=' + eDeg.toFixed(2) + '° <<<');
    if (ePt > worst) { worst = ePt; where = tag + ' 臂' + (k + 1); }
    if (eDeg * 3 > worst) { worst = eDeg * 3; where = tag + ' 臂' + (k + 1) + '(角)'; }
  }
  [3, 4].forEach(function (arms) {
    base(arms);
    b.ops.dropPin({ x: 260, y: 300 }); b.draw();
    b.ops.holdPin(0); b.ops.holdPin(1); b.ops.holdPin(2); b.draw();
    var n = (st.pins || []).length;
    out('[' + arms + '臂] 进多钉后 pins=' + n + ' multi=' + st.multi);
    for (var pass = 0; pass < 2; pass++) {
      for (var k = 0; k < Math.min(n, arms); k++) {
        st.pinIdx = k; st.adjust = true; b.draw();
        // 最后一臂切成绝对钉，覆盖「非 0 号绝对」
        if (pass === 1 && k === Math.min(n, arms) - 1) { b.ops.setKind('abs'); b.draw(); }
        var sol = b.sol(), stored = b.handleDoc(k);
        var drawn = sol && sol.pins && sol.pins[k] ? b.armPoint(sol.pins[k].C2, st.pinIdx, arms, { thetaV: st.thetaV }) : stored;
        take('P' + pass + ' 画-存 ' + arms + '臂', k, Math.hypot(drawn.x - stored.x, drawn.y - stored.y), 0);

        var p0 = b.pinDocPt(k), h0 = b.handleDoc(k), a0 = hAng(k);
        var to = { x: p0.x + 60, y: p0.y + 25 };
        ev('mousedown', p0, { button: 0 }); ev('mousemove', to, { buttons: 1 }); b.draw(); ev('mouseup', to, { button: 0 }); b.draw();
        var p1 = b.pinDocPt(k), h1 = b.handleDoc(k);
        take('P' + pass + ' 拖钉 ' + arms + '臂', k, Math.hypot((h1.x - h0.x) - (p1.x - p0.x), (h1.y - h0.y) - (p1.y - p0.y)), dAng(hAng(k), a0));

        var hq = b.handleDoc(k), pq = b.pinDocPt(k);
        var ux = hq.x - pq.x, uy = hq.y - pq.y, ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
        var tt = { x: hq.x + ux * 90, y: hq.y + uy * 90 };
        ev('mousedown', hq, { button: 0 });
        var g = st.grip;
        ev('mousemove', tt, { buttons: 1 }); b.draw(); ev('mouseup', tt, { button: 0 }); b.draw();
        var hz = b.handleDoc(k);
        take('P' + pass + ' 拖手柄 ' + arms + '臂' + (g === 'c2' ? '' : '(no-grip:' + g + ')'), k, Math.hypot(hz.x - tt.x, hz.y - tt.y), 0);
      }
      b.ops.setKind && b.ops.setKind('rel'); b.draw();
    }
  });
  out('WOST=' + worst.toFixed(2) + ' @ ' + (where || '无'));
})();

