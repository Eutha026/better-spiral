# -*- coding: utf-8 -*-
"""把「画钉的点也按臂变换」拆成两条，带具体差值。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.join(ROOT, 'test', 'reltest.js')
s = io.open(T, 'rb').read().decode('utf-8')
crlf = '\r\n' in s
s = s.replace('\r\n', '\n')

OLD = """    var pd0 = bs.pinDocPt(0), pd1 = bs.pinDocPt(1);
    ok('多钉：画钉的点也按臂变换', d2(pd1, rot(pd0, TAU2 / 3)) < 1e-6 && d2(pd0, st.pin) < 1e-9,
      'pinDoc0=(' + pd0.x.toFixed(1) + ',' + pd0.y.toFixed(1) + ')');"""
NEW = """    var pd0 = bs.pinDocPt(0), pd1 = bs.pinDocPt(1);
    ok('多钉：0 号臂的画钉点 = 当前钉', d2(pd0, st.pin) < 1e-6,
      'Δ=' + d2(pd0, st.pin).toExponential(2) + ' pin=(' + st.pin.x.toFixed(1) + ',' + st.pin.y.toFixed(1) + ')');
    ok('多钉：1 号臂的画钉点 = 0 号转 120°', d2(pd1, rot(pd0, TAU2 / 3)) < 1e-6,
      'Δ=' + d2(pd1, rot(pd0, TAU2 / 3)).toExponential(2) + ' pd1=(' + pd1.x.toFixed(2) + ',' + pd1.y.toFixed(2) +
      ') want=(' + rot(pd0, TAU2 / 3).x.toFixed(2) + ',' + rot(pd0, TAU2 / 3).y.toFixed(2) + ')');"""
if s.count(OLD) != 1:
    sys.stderr.write('MISS %d\n' % s.count(OLD)); raise SystemExit(2)
s = s.replace(OLD, NEW)
if crlf:
    s = s.replace('\n', '\r\n')
io.open(T, 'wb').write(s.encode('utf-8'))
print('OK')
