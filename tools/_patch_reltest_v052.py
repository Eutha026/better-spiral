# -*- coding: utf-8 -*-
"""往 reltest.js 追加 [18] 自动选脱钉点 断言组。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'test', 'reltest.js')
b = io.open(P, 'rb').read().decode('utf-8')
nl = '\r\n' if '\r\n' in b else '\n'
t = b.replace('\r\n', '\n')

ANCHOR = "  var onlyFail = L.filter(function (x) { return x.indexOf('FAIL') === 0 || x.indexOf('THREW') === 0; });"

GROUP = r'''    /* ---------------- 十八、自动选脱钉点（0.5.2） ---------------- */
    reset();
    var sc1 = bs.cutScan();
    ok('自动选点：正常状态下有解', !!(sc1.ok && sc1.cf != null),
      'cf=' + (sc1.cf == null ? 'null' : Math.round(sc1.cf * 100) + '%') + ' turn=' +
      (sc1.turn == null ? 'null' : Math.round(sc1.turn) + '°') + ' 最少=' +
      (sc1.minTurn == null ? 'null' : Math.round(sc1.minTurn) + '°'));
    ok('自动选点：达标解的转向 ≤ 60°', !!(sc1.ok && sc1.turn <= 60 + 1e-9),
      'turn=' + (sc1.turn == null ? '-' : sc1.turn.toFixed(2)) + '°');
    var smaller1 = (sc1.rows || []).filter(function (r) { return r.cf < sc1.cf - 1e-9 && r.turn <= 60; });
    ok('自动选点：取的是达标解里切得最少的', smaller1.length === 0,
      '更小且达标的点数=' + smaller1.length + '（共扫 ' + (sc1.rows || []).length + ' 个）');
    bs.autoCut();
    ok('自动选点：应用后 cutFrac 与手柄都回默认',
      Math.abs(st.cutFrac - sc1.cf) < 1e-9 && Math.abs(st.c2Rel.k - 1 / 3) < 1e-9 && Math.abs(st.c2Rel.ang) < 1e-9,
      'cutFrac=' + (st.cutFrac || 0).toFixed(3) + ' k=' + (st.c2Rel.k || 0).toFixed(4));
    var keepP = { x: st.pin.x, y: st.pin.y };
    bs.setPinAt({ x: C0.x + 2, y: C0.y + 2 });
    var sf1 = bs.cutScan();
    ok('自动选点：绕不开时报失败而不是勉强给解', sf1.ok === false && sf1.minTurn > 60,
      'ok=' + sf1.ok + ' 最少转向=' + (sf1.minTurn == null ? 'null' : sf1.minTurn.toFixed(1)) + '°');
    bs.setPinAt(keepP);

'''

c = t.count(ANCHOR)
if c != 1:
    print('MISS anchor: %d' % c)
    sys.exit(1)
t = t.replace(ANCHOR, GROUP + ANCHOR)
if nl != '\n':
    t = t.replace('\n', nl)
io.open(P, 'wb').write(t.encode('utf-8'))
print('ok group[18] appended')
