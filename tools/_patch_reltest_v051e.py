# -*- coding: utf-8 -*-
"""改正断言口径：多钉下每条臂画的是「自己的钉」，不是同一颗转过去。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.join(ROOT, 'test', 'reltest.js')
s = io.open(T, 'rb').read().decode('utf-8')
crlf = '\r\n' in s
s = s.replace('\r\n', '\n')

OLD = """    ok('多钉：1 号臂的画钉点 = 0 号转 120°', d2(pd1, rot(pd0, TAU2 / 3)) < 1e-6,
      'Δ=' + d2(pd1, rot(pd0, TAU2 / 3)).toExponential(2) + ' pd1=(' + pd1.x.toFixed(2) + ',' + pd1.y.toFixed(2) +
      ') want=(' + rot(pd0, TAU2 / 3).x.toFixed(2) + ',' + rot(pd0, TAU2 / 3).y.toFixed(2) + ')');"""
NEW = """    // 多钉：每条臂画的是「自己的钉」，所以按各自的比例落在自己的方位角上，不是同一颗转过去
    var rp = [0, 1, 2].map(function (k) {
      var q = bs.pinDocPt(k);
      return { r: Math.hypot(q.x - C0.x, q.y - C0.y) / R0, q: q };
    });
    ok('多钉：画钉点按各自臂的比例落位 1.05/1.25/1.05',
      Math.abs(rp[0].r - 1.05) < 0.01 && Math.abs(rp[1].r - 1.25) < 0.01 && Math.abs(rp[2].r - 1.05) < 0.01 &&
      d2(rp[1].q, pd0) > 1,
      'r/R=' + rp.map(function (v) { return v.r.toFixed(3); }).join(' / '));
    // 1 号臂的画钉点 = 把「臂 1 自己的钉」从臂 0 系转 120°
    var base1 = bs.invArmPoint(pd1, 1, 3, { thetaV: st.thetaV });
    ok('多钉：画钉点确实走了一次臂变换', d2(bs.armPoint(base1, 1, 3, { thetaV: st.thetaV }), pd1) < 1e-6 &&
      Math.abs(Math.hypot(base1.x - C0.x, base1.y - C0.y) / R0 - 1.25) < 0.01,
      'base1 半径/R=' + (Math.hypot(base1.x - C0.x, base1.y - C0.y) / R0).toFixed(3));"""
if s.count(OLD) != 1:
    sys.stderr.write('MISS %d\n' % s.count(OLD)); raise SystemExit(2)
s = s.replace(OLD, NEW)
if crlf:
    s = s.replace('\n', '\r\n')
io.open(T, 'wb').write(s.encode('utf-8'))
print('OK')
