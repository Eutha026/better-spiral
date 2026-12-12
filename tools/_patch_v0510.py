#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""0.5.10：自动选点换成「曲率变化最小」（EMV，按尺度归一化），并且不再动用户的手柄。

判据取自 fair curve 的 MVS：
    EMV = ∫(dκ/ds)² ds ，再乘 L³ 归一化（不归一化会永远选最短那条）。
平局时取离当前脱钉点最近的，避免同样的形状被选到区间另一端。
"""
import io
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent          # BetterSpiral/tools/
ROOT = HERE.parent                              # BetterSpiral/

MAIN = ROOT / "js" / "main.js"
HTML = ROOT / "index.html"


def load(p):
    return io.open(p, encoding="utf-8", newline="").read().replace("\r\n", "\n")


def save(p, s):
    io.open(p, "w", encoding="utf-8", newline="").write(s.replace("\n", "\r\n"))


def sub1(s, old, new, tag):
    n = s.count(old)
    assert n == 1, "%s: 命中 %d 次（要求 1）" % (tag, n)
    return s.replace(old, new)


# ---------------------------------------------------------------- main.js
s = load(MAIN)

# 1) 新增 tailEnergy（放在 tailTurn 之前）
TAIL_ENERGY = r"""/**
 * 尾巴的「顺滑度」：EMV = ∫(dκ/ds)² ds，再乘 L³ 把尺度除掉。
 *
 * 为什么必须归一化：曲线整体缩小 s 倍时 κ→κ/s、ds→s·ds，于是
 * ∫(dκ/ds)²ds → (1/s³)·原值。不除掉的话，越短的尾巴分数越低，
 * 判据会永远选中区间最短的一头（0.5.2 用「转向最小」时就栽在这上面，
 * 最优点永远落在扫描下界 2%）。
 *
 * 返回：emv（归一化曲率变化，越小越顺）、e2（归一化弯曲能量，仅参考）、L（弦长）
 */
function tailEnergy(tg) {
  var N = 48, px = 0, py = 0, pvx = 0, pvy = 0, pk = null, first = true;
  var len = 0, e2 = 0, emv = 0;
  for (var i = 0; i <= N; i++) {
    var t = i / N, u = 1 - t;
    var x = u * u * u * tg.E.x + 3 * u * u * t * tg.C1.x + 3 * u * t * t * tg.C2.x + t * t * t * tg.P.x;
    var y = u * u * u * tg.E.y + 3 * u * u * t * tg.C1.y + 3 * u * t * t * tg.C2.y + t * t * t * tg.P.y;
    var dx = 3 * u * u * (tg.C1.x - tg.E.x) + 6 * u * t * (tg.C2.x - tg.C1.x) + 3 * t * t * (tg.P.x - tg.C2.x);
    var dy = 3 * u * u * (tg.C1.y - tg.E.y) + 6 * u * t * (tg.C2.y - tg.C1.y) + 3 * t * t * (tg.P.y - tg.C2.y);
    var ax = 6 * u * (tg.C2.x - 2 * tg.C1.x + tg.E.x) + 6 * t * (tg.P.x - 2 * tg.C2.x + tg.C1.x);
    var ay = 6 * u * (tg.C2.y - 2 * tg.C1.y + tg.E.y) + 6 * t * (tg.P.y - 2 * tg.C2.y + tg.C1.y);
    var sp = Math.sqrt(dx * dx + dy * dy) || 1e-9;
    var k = (dx * ay - dy * ax) / (sp * sp * sp);
    if (!first) {
      var ds = Math.sqrt((x - px) * (x - px) + (y - py) * (y - py));
      len += ds;
      e2 += k * k * ds;
      if (pk !== null && ds > 1e-9) { var dk = (k - pk) / ds; emv += dk * dk * ds; }
    }
    px = x; py = y; pvx = dx; pvy = dy; pk = k; first = false;
  }
  var L = Math.sqrt((tg.P.x - tg.E.x) * (tg.P.x - tg.E.x) + (tg.P.y - tg.E.y) * (tg.P.y - tg.E.y)) || 1e-9;
  return { emv: emv * L * L * L, e2: e2 * L, L: L, len: len };
}

"""
s = sub1(s, "function tailTurn(tg) {", TAIL_ENERGY + "function tailTurn(tg) {", "tailEnergy 插入")

# 2) 重写 cutScan 的选择段
OLD_SCAN = """  var cfMin = 0.02, cfMax = 0.50, N = 48;
  var best = null, minTurn = Infinity, minCf = null, rows = [];
  for (var i = 0; i <= N; i++) {
    var cf = cfMin + (cfMax - cfMin) * i / N;
    var o2 = makeOpt();
    if (!o2) break;   // 合并态没有 o2.pins，不能拿它当退出条件（那会一扫都不扫）
    var cand = { mode: 'tag', x: base.x, y: base.y, cutFrac: cf, c2: { k: 1 / 3, ang: 0 } };
    o2.pinIdx = idx;
    o2.pin = cand;
    if (o2.pins && o2.pins.length) o2.pins[idx] = cand;
    var s2 = null;
    try { s2 = S.solve(o2); } catch (e) { continue; }
    var tg = s2.pins && s2.pins[idx];
    if (!tg || tg.mode !== 'tag' || !tg.C1 || !tg.C2) continue;
    var turn = tailTurn(tg);
    rows.push({ cf: Math.round(cf * 1e4) / 1e4, turn: Math.round(turn * 100) / 100 });
    if (turn < minTurn) { minTurn = turn; minCf = cf; }
    // 0.5.3：达标解里取「最直」（转向最小），不再取「切得最少」
    if (turn <= CUT_TURN_MAX && (!best || turn < best.turn)) best = { cf: cf, turn: turn };
  }
  return { ok: !!best, cf: best ? best.cf : null, turn: best ? best.turn : null,
           minTurn: minTurn === Infinity ? null : minTurn, minCf: minCf,
           rows: rows, idx: idx };"""

NEW_SCAN = """  var cfMin = 0.02, cfMax = 0.50, N = 48;
  var rows = [], best = null;
  // 0.5.10：把「你此刻的手柄」原样带进每个候选（c2Abs 是文档坐标，不随脱钉点变），
  // 于是评估的是「用你这根手柄，哪个脱钉点最顺」，选完也不会去改它。
  var keepC2 = c2OffAbs();
  for (var i = 0; i <= N; i++) {
    var cf = cfMin + (cfMax - cfMin) * i / N;
    var o2 = makeOpt();
    if (!o2) break;   // 合并态没有 o2.pins，不能拿它当退出条件（那会一扫都不扫）
    var cand = { mode: 'tag', x: base.x, y: base.y, cutFrac: cf };
    if (keepC2) cand.c2Abs = { x: keepC2.x, y: keepC2.y };
    else cand.c2 = { k: 1 / 3, ang: 0 };
    o2.pinIdx = idx;
    o2.pin = cand;
    if (o2.pins && o2.pins.length) o2.pins[idx] = cand;
    var s2 = null;
    try { s2 = S.solve(o2); } catch (e) { continue; }
    var tg = (s2.pins && s2.pins[idx]) || s2.pin;
    if (!tg || tg.mode !== 'tag' || !tg.C1 || !tg.C2) continue;
    var en = tailEnergy(tg);
    rows.push({ cf: Math.round(cf * 1e4) / 1e4,
                emv: en.emv, e2: en.e2, L: en.L,
                turn: Math.round(tailTurn(tg) * 100) / 100 });
  }
  if (!rows.length) return { ok: false, why: 'no-sol', rows: rows, idx: idx };
  // 取曲率变化最小；平局（核在末端钳过 cutFrac，2%–14% 常常是同一条曲线）
  // 时取离当前脱钉点最近的，避免同样的形状被选到区间另一头。
  var minE = Infinity;
  for (var k2 = 0; k2 < rows.length; k2++) if (rows[k2].emv < minE) minE = rows[k2].emv;
  var tied = rows.filter(function (r) { return r.emv <= minE * (1 + 1e-6) + 1e-12; });
  var cur = st.cutFrac || 0.2;
  tied.sort(function (a, b) { return Math.abs(a.cf - cur) - Math.abs(b.cf - cur); });
  best = tied[0];
  return { ok: true, cf: best.cf, emv: best.emv, e2: best.e2, L: best.L,
           turn: best.turn, minEmv: minE, rows: rows, idx: idx };"""

s = sub1(s, OLD_SCAN, NEW_SCAN, "cutScan 选择段")

# 3) autoCut：不再碰手柄
OLD_AUTO = """  if (!r.ok) {
    toast('这个朝向下没有达标解：最少也要转 ' + Math.round(r.minTurn) +
          '°，转一下螺线朝向或把钉挪到开口那侧', 4200);
    return r;
  }
  st.cutFrac = r.cf;
  st.c2Rel = { k: 1 / 3, ang: 0 };
  st.c2Off = null;
  st.c2 = { k: 1 / 3, ang: 0 };
  st.c2Abs = null;
  st.c2Off = null;
  if (st.pins && st.pins[st.pinIdx]) { delete st.pins[st.pinIdx].c2Abs; delete st.pins[st.pinIdx].c2Off; }
  saveActivePin();
  syncPin();
  draw();
  toast('脱钉点 ' + Math.round(r.cf * 100) + '% · 尾巴转向 ' + Math.round(r.turn) +
        '°（手柄已回默认长度）', 3600);
  return r;"""

NEW_AUTO = """  if (!r.ok) {
    toast('这个情况下算不出脱钉点，先把螺线画出来或召唤钉', 3600);
    return r;
  }
  // 只改脱钉点。手柄（c2Off / c2Abs）一个字都不动 —— 判据是「用你这根手柄，哪里最顺」。
  st.cutFrac = r.cf;
  saveActivePin();
  syncPin();
  draw();
  toast('脱钉点 ' + (Math.round(r.cf * 1000) / 10) + '% · 曲率变化 ' + r.emv.toExponential(2) +
        '（越小越顺，共试 ' + r.rows.length + ' 处）· 手柄没动', 4000);
  return r;"""

s = sub1(s, OLD_AUTO, NEW_AUTO, "autoCut 主体")

# 4) 版本号
s = sub1(s, "var VER = '0.5.9';", "var VER = '0.5.10';", "VER")

save(MAIN, s)
print("main.js  OK  (%d B)" % MAIN.stat().st_size)

# ---------------------------------------------------------------- index.html
h = load(HTML)
n = h.count("?v=0.5.9")
assert n == 3, "?v=0.5.9 命中 %d 次（要求 3）" % n
h = h.replace("?v=0.5.9", "?v=0.5.10")
save(HTML, h)
print("index.html OK  (?v=0.5.10 ×3)")
