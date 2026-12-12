# -*- coding: utf-8 -*-
"""0.5.2：自动选脱钉点（尾巴总转向 ≤ 60°，达标里取切得最少的那个）。
全部替换都断言命中次数，任何一处不对就整体不写盘。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = os.path.join(ROOT, 'js', 'main.js')
HTML = os.path.join(ROOT, 'index.html')
CSS = os.path.join(ROOT, 'css', 'main.css')

def read(p):
    b = io.open(p, 'rb').read().decode('utf-8')
    nl = '\r\n' if '\r\n' in b else '\n'
    return b.replace('\r\n', '\n'), nl

def save(p, text, nl):
    if nl != '\n':
        text = text.replace('\n', nl)
    io.open(p, 'wb').write(text.encode('utf-8'))

def sub(t, old, new, n, tag):
    c = t.count(old)
    if c != n:
        print('MISS %s: hits=%d expect=%d' % (tag, c, n))
        sys.exit(1)
    print('ok  %s: +%d' % (tag, n))
    return t.replace(old, new)

# ---------------------------------------------------------------- main.js
main, mnl = read(JS)

main = sub(main,
    "var LOCK_TOL = 12;   // 方向锁的滞后带宽（屏幕像素）：离轴超过它就自由，回到带内立刻回锁",
    "var LOCK_TOL = 12;   // 方向锁的滞后带宽（屏幕像素）：离轴超过它就自由，回到带内立刻回锁\n"
    "var CUT_TURN_MAX = 60;   // 自动选脱钉点：尾巴总转向超过这个度数就算「绕圈」，不给解（度）",
    1, 'C0 阈值常量')

BLOCK = r'''
/* ---------------------------------------------------------------- 自动选脱钉点（0.5.2）
   判据不是「尾巴离螺线多远」，而是「尾巴绕了多少」：沿三次贝塞尔采样 16 段，
   把相邻段方向角的变化取绝对值累加，就是总转向角。
   长绕行和贴着钉正下方的急钩，这两个丑东西的转向都大——一个数同时枪毙，
   而「最小间距 / 离当前最近」这类规则恰好会主动选中它们。
   扫描顺序 = 从切得最少往多切走，取第一个达标的 → 天然满足「达标里保留最多螺线」。 */

/** 尾巴的总转向角（度） */
function tailTurn(tg) {
  var N = 16, px = 0, py = 0, pang = null, sum = 0;
  for (var i = 0; i <= N; i++) {
    var t = i / N, u = 1 - t;
    var x = u * u * u * tg.E.x + 3 * u * u * t * tg.C1.x + 3 * u * t * t * tg.C2.x + t * t * t * tg.P.x;
    var y = u * u * u * tg.E.y + 3 * u * u * t * tg.C1.y + 3 * u * t * t * tg.C2.y + t * t * t * tg.P.y;
    if (i > 0) {
      var dx = x - px, dy = y - py;
      if (Math.hypot(dx, dy) > 1e-9) {
        var an = Math.atan2(dy, dx);
        if (pang !== null) {
          var dd = an - pang;
          while (dd > Math.PI) dd -= TAU;
          while (dd < -Math.PI) dd += TAU;
          sum += Math.abs(dd);
        }
        pang = an;
      }
    }
    px = x; py = y;
  }
  return sum * 180 / Math.PI;
}

/** 扫一遍脱钉点：返回 { ok, cf, turn, minTurn, minCf, rows }，不改任何状态 */
function cutScan() {
  var o = makeOpt();
  if (!o) return { ok: false, why: 'no-spiral' };
  if (!o.pins) return { ok: false, why: 'no-pin' };
  var idx = o.pinIdx || 0, base = o.pins[idx];
  if (!base) return { ok: false, why: 'no-pin' };
  var cfMin = 0.02, cfMax = 0.50, N = 48;
  var best = null, minTurn = Infinity, minCf = null, rows = [];
  for (var i = 0; i <= N; i++) {
    var cf = cfMin + (cfMax - cfMin) * i / N;
    var o2 = makeOpt();
    if (!o2 || !o2.pins) break;
    var cand = { mode: 'tag', x: base.x, y: base.y, cutFrac: cf, c2: { k: 1 / 3, ang: 0 } };
    o2.pinIdx = idx;
    o2.pin = cand;
    o2.pins[idx] = cand;
    var s2 = null;
    try { s2 = S.solve(o2); } catch (e) { continue; }
    var tg = s2.pins && s2.pins[idx];
    if (!tg || tg.mode !== 'tag' || !tg.C1 || !tg.C2) continue;
    var turn = tailTurn(tg);
    rows.push({ cf: Math.round(cf * 1e4) / 1e4, turn: Math.round(turn * 100) / 100 });
    if (turn < minTurn) { minTurn = turn; minCf = cf; }
    if (!best && turn <= CUT_TURN_MAX) best = { cf: cf, turn: turn };
  }
  return { ok: !!best, cf: best ? best.cf : null, turn: best ? best.turn : null,
           minTurn: minTurn === Infinity ? null : minTurn, minCf: minCf,
           rows: rows, idx: idx };
}

/** 按钮：按一次修一次；没有达标解就报失败，不勉强给一个绕圈的 */
function autoCut() {
  var r = cutScan();
  if (r.why === 'no-spiral') { toast('先画出螺线'); return r; }
  if (r.why === 'no-pin') { toast('先双击画布召唤钉'); return r; }
  if (!r.ok) {
    toast('这个朝向下没有达标解：最少也要转 ' + Math.round(r.minTurn) +
          '°，转一下螺线朝向或把钉挪到开口那侧', 4200);
    return r;
  }
  st.cutFrac = r.cf;
  st.c2Rel = { k: 1 / 3, ang: 0 };
  st.c2 = { k: 1 / 3, ang: 0 };
  st.c2Abs = null;
  if (st.pins && st.pins[st.pinIdx]) delete st.pins[st.pinIdx].c2Abs;
  saveActivePin();
  syncPin();
  draw();
  toast('脱钉点 ' + Math.round(r.cf * 100) + '% · 尾巴转向 ' + Math.round(r.turn) +
        '°（手柄已回默认长度）', 3600);
  return r;
}

'''

main = sub(main, "function paintPin(o) {\n  var infoEl = $('row-pininfo'), kindRow = $('row-pinkind');",
           BLOCK.lstrip('\n') + "function paintPin(o) {\n  var infoEl = $('row-pininfo'), kindRow = $('row-pinkind');",
           1, 'C1 三个函数')

main = sub(main,
    "  if (kindRow) kindRow.hidden = !(st.pinMode === 'tag' && st.adjust);",
    "  if (kindRow) kindRow.hidden = !(st.pinMode === 'tag' && st.adjust);\n"
    "  var acRow = $('row-autocut');\n"
    "  if (acRow) acRow.hidden = !(st.pinMode === 'tag' && st.pin);",
    1, 'C2 按钮显隐')

main = sub(main, "  $('btn-ref').addEventListener('click', refRefresh);",
           "  $('btn-autocut').addEventListener('click', autoCut);\n"
           "  $('btn-ref').addEventListener('click', refRefresh);",
           1, 'C3 绑定按钮')

main = sub(main, "window.__bs = { st: st, draw: draw, syncUI: syncUI, solve: S.solve, makeOpt: makeOpt,",
           "window.__bs = { st: st, draw: draw, syncUI: syncUI, solve: S.solve, makeOpt: makeOpt,\n"
           "  tailTurn: tailTurn, cutScan: cutScan, autoCut: autoCut,",
           1, 'C4 导出')

main = sub(main, "var VER = '0.5.1';", "var VER = '0.5.2';", 1, 'C5 版本号')

# ---------------------------------------------------------------- index.html
html, hnl = read(HTML)

html = sub(html, "?v=0.5.1", "?v=0.5.2", 3, 'H1 缓存戳')

html = sub(html,
    '        <div class="row" id="row-pininfo" hidden>\n'
    '          <label>钉</label>\n'
    '          <div class="val" id="lb-pininfo">—</div>\n'
    '        </div>',
    '        <div class="row" id="row-pininfo" hidden>\n'
    '          <label>钉</label>\n'
    '          <div class="val" id="lb-pininfo">—</div>\n'
    '        </div>\n'
    '        <div class="row" id="row-autocut" hidden>\n'
    '          <label>脱钉点</label>\n'
    '          <button class="cutbtn" id="btn-autocut" title="在当前朝向下找一个不绕圈的脱钉点；连最直的也要转超过 60° 就报失败">自动选点</button>\n'
    '        </div>',
    1, 'H2 自动选点按钮')

# ---------------------------------------------------------------- css
css, cnl = read(CSS)
css = css.rstrip('\n') + ('\n\n'
    '/* 自动选脱钉点（0.5.2） */\n'
    '#row-autocut{align-items:center}\n'
    '.cutbtn{flex:0 0 auto;height:22px;padding:0 10px;font-size:12px;border-radius:3px;\n'
    '  background:#2d5fa8;border:1px solid #3f7bd0;color:#e6e6e6;cursor:pointer}\n'
    '.cutbtn:hover{background:#3569b8}\n'
    '.cutbtn:active{background:#24508f}\n') + '\n'
print('ok  S1 样式')

save(JS, main, mnl)
save(HTML, html, hnl)
save(CSS, css, cnl)
print('WRITTEN')
