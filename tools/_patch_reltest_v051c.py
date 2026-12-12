# -*- coding: utf-8 -*-
"""补一条：画钉用的 pinDocPt 也按臂变换（paintPin 的点来源）。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.join(ROOT, 'test', 'reltest.js')
s = io.open(T, 'rb').read().decode('utf-8')
crlf = '\r\n' in s
s = s.replace('\r\n', '\n')

ANCHOR = """      'r=' + st.pins.map(function (v) { return v.rel ? v.rel.rRatio.toFixed(3) : 'null'; }).join(','));
  })();"""
NEW = """      'r=' + st.pins.map(function (v) { return v.rel ? v.rel.rRatio.toFixed(3) : 'null'; }).join(','));

    var pd0 = bs.pinDocPt(0), pd1 = bs.pinDocPt(1);
    ok('多钉：画钉的点也按臂变换', d2(pd1, rot(pd0, TAU2 / 3)) < 1e-6 && d2(pd0, st.pin) < 1e-9,
      'pinDoc0=(' + pd0.x.toFixed(1) + ',' + pd0.y.toFixed(1) + ')');
  })();"""
if s.count(ANCHOR) != 1:
    sys.stderr.write('MISS %d\n' % s.count(ANCHOR)); raise SystemExit(2)
s = s.replace(ANCHOR, NEW)
if crlf:
    s = s.replace('\n', '\r\n')
io.open(T, 'wb').write(s.encode('utf-8'))
print('OK')
