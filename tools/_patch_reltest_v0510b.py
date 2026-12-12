#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把 reltest.js 里按旧判据（转向 ≤60°、失败、手柄回默认）写的断言，改成 0.5.10 的新语义。"""
import io
from pathlib import Path

P = Path(__file__).resolve().parent.parent / "test" / "reltest.js"
s = io.open(P, encoding="utf-8", newline="").read().replace("\r\n", "\n")


def sub1(old, new, tag):
    global s
    n = s.count(old)
    assert n == 1, "%s 命中 %d 次" % (tag, n)
    s = s.replace(old, new)


# 1) 「达标解的转向 ≤ 60°」→ 判据换成曲率变化，这里只钉「确实算出了一个数」
sub1("""    ok('自动选点：达标解的转向 ≤ 60°', !!(sc1.ok && sc1.turn <= 60 + 1e-9),
      'turn=' + (sc1.turn == null ? '-' : sc1.turn.toFixed(2)) + '°');""",
     """    ok('自动选点：给出了曲率变化读数', !!(sc1.ok && sc1.emv != null && isFinite(sc1.emv)),
      'emv=' + (sc1.emv == null ? '-' : sc1.emv.toExponential(3)) + '');""",
     "转向≤60")

# 2) 「取的是达标解里切得最少的」→ 改成「扫过的候选里有更优的就会被挑走」
sub1("""    var smaller1 = (sc1.rows || []).filter(function (r) { return r.cf < sc1.cf - 1e-9 && r.turn <= 60; });
    ok('自动选点：取的是达标解里切得最少的', smaller1.length === 0,
      '更小且达标的点数=' + smaller1.length + '（共扫 ' + (sc1.rows || []).length + ' 个）');""",
     """    var better1 = (sc1.rows || []).filter(function (r) { return r.emv < sc1.emv * (1 - 1e-6); });
    ok('自动选点：没有更低的曲率变化被漏掉', better1.length === 0,
      '更优的点数=' + better1.length + '（共扫 ' + (sc1.rows || []).length + ' 个）');""",
     "切得最少")

# 3) 「应用后 cutFrac 与手柄都回默认」→ 手柄必须原样保留
sub1("""    bs.autoCut();
    ok('自动选点：应用后 cutFrac 与手柄都回默认',
      Math.abs(st.cutFrac - sc1.cf) < 1e-9 && Math.abs(st.c2Rel.k - 1 / 3) < 1e-9 && Math.abs(st.c2Rel.ang) < 1e-9,
      'cutFrac=' + (st.cutFrac || 0).toFixed(3) + ' k=' + (st.c2Rel.k || 0).toFixed(4));""",
     """    var c2Before1 = JSON.stringify(st.c2Off) + '|' + JSON.stringify(st.c2Abs);
    bs.autoCut();
    ok('自动选点：应用后脱钉点被写回、手柄原样保留',
      Math.abs(st.cutFrac - sc1.cf) < 1e-9 && c2Before1 === JSON.stringify(st.c2Off) + '|' + JSON.stringify(st.c2Abs),
      'cutFrac=' + (st.cutFrac || 0).toFixed(3) + ' 手柄=' + (c2Before1 === JSON.stringify(st.c2Off) + '|' + JSON.stringify(st.c2Abs) ? '未动' : '被改了'));""",
     "回默认")

# 4) 「绕不开时报失败」→ 现在按「选择勉强」总有解
sub1("""    ok('自动选点：绕不开时报失败而不是勉强给解', sf1.ok === false && sf1.minTurn > 60,
      'ok=' + sf1.ok + ' 最少转向=' + (sf1.minTurn == null ? 'null' : sf1.minTurn.toFixed(1)) + '°');""",
     """    ok('自动选点：钉贴着圆心也照样给解（选择勉强）', sf1.ok === true && sf1.cf != null,
      'ok=' + sf1.ok + ' cf=' + (sf1.cf == null ? '-' : (Math.round(sf1.cf * 1000) / 10) + '%'));""",
     "绕不开")

# 5) [19] 「取的是达标解里最直的那条」→ 曲率变化最小
sub1("""    var feas = (sc.rows || []).filter(function (x) { return x.turn <= 60; });
    var minT = Math.min.apply(null, feas.map(function (x) { return x.turn; }));
    // rows 里的 turn 是给面板看的两位小数，best.turn 是原值：只要求「不差于任何一条达标候选」
    ok('自动选点：取的是达标解里最直的那条',
      !!sc.ok && sc.turn <= 60 && sc.turn <= minT + 1e-6,
      '选中=' + (sc.turn == null ? 'null' : sc.turn.toFixed(4)) + '° 达标候选最小=' + minT.toFixed(4) +
      '° 达标条数=' + feas.length + '/' + (sc.rows || []).length);""",
     """    var minE3 = Math.min.apply(null, (sc.rows || []).map(function (x) { return x.emv; }));
    ok('自动选点：取的是曲率变化最小的那条',
      !!sc.ok && sc.emv <= minE3 * (1 + 1e-6) + 1e-12,
      '选中=' + (sc.emv == null ? 'null' : sc.emv.toExponential(3)) + ' 候选最小=' + minE3.toExponential(3) +
      ' 脱钉点=' + (Math.round(sc.cf * 1000) / 10) + '%');""",
     "最直")

# 6) 合并态那条不再读 minTurn
sub1("""    ok('合并态：自动选点不再误报「先召唤钉」',
      r2.why !== 'no-pin' && r2.minTurn != null,
      'why=' + (r2.why || '-') + ' ok=' + r2.ok + ' minTurn=' +
      (r2.minTurn == null ? '-' : r2.minTurn.toFixed(1)));""",
     """    ok('合并态：自动选点不再误报「先召唤钉」',
      r2.why !== 'no-pin' && r2.emv != null,
      'why=' + (r2.why || '-') + ' ok=' + r2.ok + ' emv=' +
      (r2.emv == null ? '-' : r2.emv.toExponential(3)));""",
     "合并态")

# 7) [20] 里那条「手柄一点没动」只比真值（c2Off/c2Abs），c2 是每帧重算的派生量
sub1("""  var before = JSON.stringify(st.c2Off) + '|' + JSON.stringify(st.c2Abs) + '|' + JSON.stringify(st.c2);
  bs.autoCut();
  var after = JSON.stringify(st.c2Off) + '|' + JSON.stringify(st.c2Abs) + '|' + JSON.stringify(st.c2);""",
     """  var before = JSON.stringify(st.c2Off) + '|' + JSON.stringify(st.c2Abs);
  bs.autoCut();
  var after = JSON.stringify(st.c2Off) + '|' + JSON.stringify(st.c2Abs);""",
     "手柄没动")

io.open(P, "w", encoding="utf-8", newline="").write(s.replace("\n", "\r\n"))
print("reltest.js OK")
