# -*- coding: utf-8 -*-
"""0.5.1 补丁 c：reltest.js 追加 [17] 多钉断言组。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.join(ROOT, 'test', 'reltest.js')

s = io.open(T, 'rb').read().decode('utf-8')
crlf = '\r\n' in s
s = s.replace('\r\n', '\n')

ANCHOR = "  var onlyFail = L.filter(function (x) { return x.indexOf('FAIL') === 0 || x.indexOf('THREW') === 0; });"
if s.count(ANCHOR) != 1:
    sys.stderr.write('MISS anchor %d\n' % s.count(ANCHOR))
    raise SystemExit(2)

BLOCK = r'''  // [17] 多钉（0.5.1）：每条臂一份钉，pin/pinRel/cutFrac/c2 只是「当前臂」的视图
  (function () {
    st.pinMode = 'tag'; st.pinKind = 'rel'; st.mirror = false; st.adjust = false; st.pick = null;
    st.center = { x: C0.x, y: C0.y }; st.rEnd = R0; st.thetaV = T0;
    st.arms = 1; st.pins = []; st.pinIdx = 0; st.pin = null; st.pinRel = null;
    st.c2Rel = { k: 1 / 3, ang: 0 }; st.c2 = { k: 1 / 3, ang: 0 }; st.c2Abs = null; st.c2Restore = null;
    var a0 = st.thetaV + 1.15;
    bs.setPinAt({ x: st.center.x + 1.05 * R0 * Math.cos(a0), y: st.center.y + 1.05 * R0 * Math.sin(a0) });
    bs.draw();
    var one = st.pins.length;

    st.arms = 3; bs.draw();
    ok('多钉：pins 补齐到臂数', st.pins.length === 3 && one === 1,
      'len=' + st.pins.length + '（1 臂时 ' + one + '）');
    ok('多钉：新臂继承臂 0',
      Math.abs(st.pins[1].rel.rRatio - st.pins[0].rel.rRatio) < 1e-9 &&
      Math.abs(st.pins[2].rel.rRatio - st.pins[0].rel.rRatio) < 1e-9,
      'r=' + [0, 1, 2].map(function (k) { return st.pins[k].rel.rRatio.toFixed(4); }).join(','));

    function rot(q, b) {
      var c = Math.cos(b), sn = Math.sin(b), dx = q.x - C0.x, dy = q.y - C0.y;
      return { x: C0.x + dx * c - dy * sn, y: C0.y + dx * sn + dy * c };
    }
    var h0 = bs.pinHandlePt(0), h1 = bs.pinHandlePt(1);
    ok('多钉：臂 1 钉 = 臂 0 钉转 120°', d2(h1, rot(h0, TAU2 / 3)) < 1e-6,
      'Δ=' + d2(h1, rot(h0, TAU2 / 3)).toExponential(2));

    bs.switchPinIdx(1);
    var a1 = st.thetaV + 2.1;
    bs.setPinAt({ x: st.center.x + 1.25 * R0 * Math.cos(a1), y: st.center.y + 1.25 * R0 * Math.sin(a1) });
    bs.draw();
    ok('多钉：只改臂 1，臂 0 不动',
      Math.abs(st.pins[0].rel.rRatio - 1.05) < 1e-6 && Math.abs(st.pins[1].rel.rRatio - 1.25) < 1e-3,
      'r0=' + st.pins[0].rel.rRatio.toFixed(4) + ' r1=' + st.pins[1].rel.rRatio.toFixed(4));

    var arms3 = bs.tmpArms();
    var rs = arms3.map(function (a) { var t = a[a.length - 1]; return Math.hypot(t.x - C0.x, t.y - C0.y) / R0; });
    ok('多钉：三条尾巴半径 1.05 / 1.25 / 1.05',
      rs.length === 3 && Math.abs(rs[0] - 1.05) < 0.01 && Math.abs(rs[1] - 1.25) < 0.01 && Math.abs(rs[2] - 1.05) < 0.01,
      'r/R=' + rs.map(function (v) { return v.toFixed(3); }).join(' / '));

    var q = { x: C0.x + 77, y: C0.y - 41 }, e1 = 0;
    [[false, 3], [true, 3], [false, 2], [true, 4]].forEach(function (cf) {
      st.mirror = cf[0]; st.arms = cf[1]; bs.draw();
      for (var k = 0; k < cf[1]; k++) {
        var f = bs.armPoint(q, k, cf[1], { thetaV: st.thetaV });
        var b = bs.invArmPoint(f, k, cf[1], { thetaV: st.thetaV });
        e1 = Math.max(e1, d2(b, q));
      }
    });
    ok('多钉：armPoint / invArmPoint 往返', e1 < 1e-9,
      'maxErr=' + e1.toExponential(2) + '（镜像×臂数 4 组）');

    st.mirror = false; st.arms = 3; st.pinKind = 'rel'; st.pinIdx = 1; bs.draw();
    var pv = bs.curParams();
    ok('多钉：预设存三条钉',
      !!(pv.pins && pv.pins.length === 3) &&
      Math.abs(pv.pins[0].rRatio - 1.05) < 1e-3 && Math.abs(pv.pins[1].rRatio - 1.25) < 1e-3,
      'pins=' + (pv.pins ? pv.pins.map(function (v) { return v.rRatio.toFixed(2); }).join(',') : 'null'));
    ok('多钉：预设里的 pin 写的是臂 0', !!(pv.pin && pv.pins && Math.abs(pv.pin.rRatio - pv.pins[0].rRatio) < 1e-9),
      'pin=' + (pv.pin ? pv.pin.rRatio.toFixed(4) : 'null') + ' pins[0]=' + (pv.pins ? pv.pins[0].rRatio.toFixed(4) : 'null'));

    bs.loadPreset(pv);
    ok('多钉：预设往返三条钉都在',
      st.pins.length === 3 && Math.abs(st.pins[0].rel.rRatio - 1.05) < 1e-3 && Math.abs(st.pins[1].rel.rRatio - 1.25) < 1e-3,
      'r=' + st.pins.map(function (v) { return v.rel ? v.rel.rRatio.toFixed(3) : 'null'; }).join(','));
  })();

'''

s = s.replace(ANCHOR, BLOCK + ANCHOR)
if crlf:
    s = s.replace('\n', '\r\n')
io.open(T, 'wb').write(s.encode('utf-8'))
print('WRITTEN reltest=%d' % len(s))
