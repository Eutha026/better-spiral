#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""0.5.10 断言：自动选点改用「曲率变化最小」，且不动用户手柄。"""
import io
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
P = ROOT / "test" / "reltest.js"

s = io.open(P, encoding="utf-8", newline="").read().replace("\r\n", "\n")

ANCHOR = """  ok('数字输入：提交后写回参数', Math.round(st.arms) === 8, 'arms=' + st.arms + '（9 被钳到上限 8）');
})();
"""

BLOCK = """  ok('数字输入：提交后写回参数', Math.round(st.arms) === 8, 'arms=' + st.arms + '（9 被钳到上限 8）');
})();

// [20] 0.5.10 自动选点：判据换成「曲率变化最小」，且不动手柄
(function () {
  bs.exitAdjust();
  st.arms = 1; st.turns = 3; st.center = { x: 0, y: 0 }; st.rEnd = 250; st.thetaV = 0;
  bs.draw();

  var sc = bs.cutScan();
  ok('自动选点：扫到候选', sc.ok && sc.rows.length > 10, 'rows=' + sc.rows.length + ' cf=' + sc.cf);

  var sorted = sc.rows.slice().sort(function (a, b) { return a.emv - b.emv; });
  var top = sorted[0];
  ok('自动选点：返回的是曲率变化最小的那处',
    !!top && Math.abs(top.emv - sc.emv) <= Math.abs(sc.emv) * 1e-6 + 1e-12,
    'top=' + (top && top.emv).toExponential(3) + ' 返回=' + sc.emv.toExponential(3) +
    ' 脱钉点=' + (Math.round(sc.cf * 1000) / 10) + '%');

  // 造一根用户自己的手柄，再点自动选点，手柄必须一个字都不变
  st.cutFrac = 0.2; st.c2Abs = null; st.c2Off = { dx: 40, dy: 30 };
  st.c2 = { k: 0.4, ang: 0.35 };
  bs.syncPin(); bs.draw();
  var before = JSON.stringify(st.c2Off) + '|' + JSON.stringify(st.c2Abs) + '|' + JSON.stringify(st.c2);
  bs.autoCut();
  var after = JSON.stringify(st.c2Off) + '|' + JSON.stringify(st.c2Abs) + '|' + JSON.stringify(st.c2);
  ok('自动选点：手柄一点没动', before === after, 'before=' + before + ' after=' + after);

  ok('自动选点：脱钉点落在扫描区间内', st.cutFrac >= 0.02 - 1e-9 && st.cutFrac <= 0.50 + 1e-9,
    'cutFrac=' + (Math.round(st.cutFrac * 1000) / 10) + '%');
})();
"""

assert s.count(ANCHOR) == 1, "锚点命中 %d 次" % s.count(ANCHOR)
s = s.replace(ANCHOR, BLOCK)
io.open(P, "w", encoding="utf-8", newline="").write(s.replace("\n", "\r\n"))
print("reltest.js OK")
