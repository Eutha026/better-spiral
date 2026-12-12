/* 偏移量化探针 v2：**不假定臂数**。臂数 2..6 × 镜像开关，逐臂测四件事：
   1) 画出来的手柄 vs 存下来的手柄（绘制层是否少/多转一次）
   2) 切当前钉后同一颗的角度是否变（顺位循环）
   3) 拖这颗钉：落点跟手、角度不变
   4) 拖这颗手柄：落点跟鼠标（沿轴拖，避开方向锁）
   任何 ≥2pt 或 ≥10° 的项打 <<<；末尾给全局 worst。 */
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

  function setup(arms, mirror) {
    st.family = 'arch'; st.center = { x: 0, y: 300 }; st.rEnd = 180; st.thetaV = 0;
    st.turns = 3; st.arms = arms; st.mirror = !!mirror; st.ccw = false;
    st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.cutFrac = 0.2; st.adjust = true;
    st.ref = null; st.lastSnap = null;
    var p0 = { x: 260, y: 300 }, h0 = { x: 320, y: 360 };
    st.pins = [];
    for (var k = 0; k < arms; k++) {
      st.pins.push({
        pin: b.armPoint(p0, k, arms, { thetaV: 0 }),
        handle: b.armPoint(h0, k, arms, { thetaV: 0 }),
        kind: 'rel', linked: false
      });
    }
    b.draw();
  }

  var worstPt = 0, worstDeg = 0, worstWhere = '';
  function take(tag, k, ePt, eDeg) {
    if (ePt > 2 || eDeg >= 10) out(tag + ' 臂' + (k + 1) + '  点差=' + ePt.toFixed(2) + 'pt 角差=' + eDeg.toFixed(2) + '° <<<');
    if (ePt > worstPt) { worstPt = ePt; worstWhere = tag + ' 臂' + (k + 1) + ' 点差'; }
    if (eDeg > worstDeg) { worstDeg = eDeg; worstWhere = tag + ' 臂' + (k + 1) + ' 角差'; }
  }

  [2, 3, 4, 5, 6].forEach(function (arms) {
    [false, true].forEach(function (mirror) {
      var tag0 = arms + '臂' + (mirror ? '+镜像' : '');
      // 1) 画出来的 vs 存下来的
      setup(arms, mirror);
      for (var k = 0; k < arms; k++) {
        st.pinIdx = k; b.draw();
        var sol = b.sol();
        var stored = b.handleDoc(k);
        var drawn = sol && sol.pins && sol.pins[k] ? b.armPoint(sol.pins[k].C2, st.pinIdx, arms, { thetaV: st.thetaV }) : stored;
        take('1 画-存 ' + tag0, k, Math.hypot(drawn.x - stored.x, drawn.y - stored.y), 0);
      }
      // 2) 切当前钉后角度变化
      setup(arms, mirror);
      var base = [];
      for (var k2 = 0; k2 < arms; k2++) { st.pinIdx = k2; b.draw(); base[k2] = hAng(k2); }
      for (var t = 0; t < arms; t++) {
        st.pinIdx = t; b.draw();
        for (var k3 = 0; k3 < arms; k3++) take('2 切钉 ' + tag0, k3, 0, dAng(hAng(k3), base[k3]));
      }
      // 3) 拖钉 / 4) 拖手柄
      for (var k4 = 0; k4 < arms; k4++) {
        setup(arms, mirror);
        st.pinIdx = k4; b.draw();
        var p0 = b.pinDocPt(k4), h0 = b.handleDoc(k4), a0 = hAng(k4);
        var to = { x: p0.x + 70, y: p0.y - 40 };
        ev('mousedown', p0, { button: 0 }); ev('mousemove', to, { buttons: 1 }); b.draw(); ev('mouseup', to, { button: 0 }); b.draw();
        var p1 = b.pinDocPt(k4), h1 = b.handleDoc(k4);
        take('3 拖钉 ' + tag0, k4, Math.hypot((h1.x - h0.x) - (p1.x - p0.x), (h1.y - h0.y) - (p1.y - p0.y)), dAng(hAng(k4), a0));

        setup(arms, mirror);
        st.pinIdx = k4; b.draw();
        var hq = b.handleDoc(k4), pq = b.pinDocPt(k4);
        var ux = hq.x - pq.x, uy = hq.y - pq.y, ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
        var tt = { x: hq.x + ux * 100, y: hq.y + uy * 100 };
        ev('mousedown', hq, { button: 0 });
        var g = st.grip;
        ev('mousemove', tt, { buttons: 1 }); b.draw(); ev('mouseup', tt, { button: 0 }); b.draw();
        var hz = b.handleDoc(k4);
        take('4 拖手柄 ' + tag0 + (g === 'c2' ? '' : '(没抓住:' + g + ')'), k4, Math.hypot(hz.x - tt.x, hz.y - tt.y), 0);
      }
    });
  });
  out('WOST 点差=' + worstPt.toFixed(2) + 'pt 角差=' + worstDeg.toFixed(2) + '° @ ' + (worstWhere || '无'));
})();
