#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""九宫格对照图生成器（一次性测量件，不属于产品代码）。

用途：把 48 个脱钉点候选画出来，看「自动选点」挑的那条到底是不是人眼觉得最美的那条。
产物：test/_out/mvsgrid.html（用 Edge headless 截图）。

两种判据都算，并且都做了尺度归一化：
    E2  = ∫κ² ds     ，归一化 E2·L   （L = 弦长；不归一化的话缩放一个更小的同形曲线能量更低，永远选最短）
    EMV = ∫(dκ/ds)² ds，归一化 EMV·L³
"""
import io
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = HERE / "_out"

GRID_JS = r"""
<script>
(function () {
  try {
    var bs = window.__bs;
    if (!bs) { document.title = 'NO __bs'; return; }
    var st = bs.st;
    // 把钉挪到外圈之外 1.35 倍半径处，复现事故截图那种「钉离螺线很远」的处境。
    // 注意：只改 st.pin，不调 syncPin()——syncPin 会把状态切换成多钉形态，
    // 之后 o.pins[0]=cand 会被 solve 忽略（它转去读 pinAbs），48 个候选会全变成同一条。
    var _c = st.center, _R = st.rEnd, _a = st.thetaV + 0.95;
    var P = { x: _c.x + _R * 1.35 * Math.cos(_a), y: _c.y + _R * 1.35 * Math.sin(_a) };
    st.pin = { x: P.x, y: P.y };

    function ptArr(c) {                       // 曲线可能被压成 Float32Array [x0,y0,x1,y1,…]
      if (!c) return [];
      if (c.length && typeof c[0] === 'number') {
        var o = [];
        for (var i = 0; i + 1 < c.length; i += 2) o.push({ x: c[i], y: c[i + 1] });
        return o;
      }
      if (Array.isArray(c)) return c;
      return [];
    }
    function bez(E, C1, C2, Q, t) {
      var u = 1 - t, u2 = u * u, t2 = t * t;
      return { x: u2 * u * E.x + 3 * u2 * t * C1.x + 3 * u * t2 * C2.x + t2 * t * Q.x,
               y: u2 * u * E.y + 3 * u2 * t * C1.y + 3 * u * t2 * C2.y + t2 * t * Q.y };
    }
    function d1(E, C1, C2, Q, t) {
      var u = 1 - t;
      return { x: 3 * u * u * (C1.x - E.x) + 6 * u * t * (C2.x - C1.x) + 3 * t * t * (Q.x - C2.x),
               y: 3 * u * u * (C1.y - E.y) + 6 * u * t * (C2.y - C1.y) + 3 * t * t * (Q.y - C2.y) };
    }
    function d2(E, C1, C2, Q, t) {
      var u = 1 - t;
      return { x: 6 * u * (C2.x - 2 * C1.x + E.x) + 6 * t * (Q.x - 2 * C2.x + C1.x),
               y: 6 * u * (C2.y - 2 * C1.y + E.y) + 6 * t * (Q.y - 2 * C2.y + C1.y) };
    }
    function metrics(E, C1, C2, Q) {
      var N = 96, prev = bez(E, C1, C2, Q, 0), prevK = null, len = 0, e2 = 0, emv = 0;
      for (var i = 0; i <= N; i++) {
        var t = i / N, p = bez(E, C1, C2, Q, t);
        var v = d1(E, C1, C2, Q, t), a = d2(E, C1, C2, Q, t);
        var sp = Math.hypot(v.x, v.y) || 1e-9;
        var k = (v.x * a.y - v.y * a.x) / (sp * sp * sp);
        var ds = i ? Math.hypot(p.x - prev.x, p.y - prev.y) : 0;
        len += ds; e2 += k * k * ds;
        if (prevK !== null && ds > 1e-9) { var dk = (k - prevK) / ds; emv += dk * dk * ds; }
        prev = p; prevK = k;
      }
      var L = Math.hypot(Q.x - E.x, Q.y - E.y) || 1e-9;
      return { len: len, L: L, e2n: e2 * L, emvn: emv * L * L * L };
    }

    var rows = [];
    for (var i = 0; i <= 48; i++) {
      var cf = 0.02 + (0.50 - 0.02) * i / 48;
      var o = bs.makeOpt();
      if (!o) break;
      var cand = { mode: 'tag', x: P.x, y: P.y, cutFrac: cf, c2: { k: 1 / 3, ang: 0 } };
      o.pinIdx = 0; o.pin = cand;
      if (o.pins && o.pins.length) o.pins[0] = cand;
      var s = null;
      try { s = bs.solve(o); } catch (e) { continue; }
      var tg = (s.pins && s.pins[0]) || s.pin;
      if (!tg || !tg.C1 || !tg.C2 || !tg.E || !tg.P) continue;
      rows.push({ cf: cf, tg: tg, m: metrics(tg.E, tg.C1, tg.C2, tg.P),
                  curve: ptArr(s._curve), turn: bs.tailTurn(tg) });
    }
    if (!rows.length) { document.title = 'NO ROWS'; return; }

    var byMV = rows.slice().sort(function (a, b) { return a.m.emvn - b.m.emvn; });
    var byE2 = rows.slice().sort(function (a, b) { return a.m.e2n - b.m.e2n; });
    byE2.forEach(function (r, i) { r.rankE2 = i + 1; });

    // 公共包围盒（所有候选共用一个尺度，才看得出长短）
    var bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    function grow(q) { if (!q || !isFinite(q.x) || !isFinite(q.y)) return;
      bx0 = Math.min(bx0, q.x); by0 = Math.min(by0, q.y);
      bx1 = Math.max(bx1, q.x); by1 = Math.max(by1, q.y); }
    rows.forEach(function (r) {
      r.curve.forEach(grow);
      grow(r.tg.E); grow(r.tg.P); grow(r.tg.C1); grow(r.tg.C2);
    });

    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;background:#1b1b1b;z-index:99999;overflow:auto;padding:12px 12px 0';
    document.body.appendChild(wrap);

    var h = document.createElement('div');
    h.style.cssText = 'color:#d8d8d8;font:bold 15px/1.6 "Microsoft YaHei UI";margin-bottom:2px';
    h.textContent = '脱钉点候选 · 按「曲率变化最小」（EMV，已按尺度归一化）排序 · 同一颗钉、同一根默认手柄';
    wrap.appendChild(h);
    var h2 = document.createElement('div');
    h2.style.cssText = 'color:#9a9a9a;font:12px/1.7 "Microsoft YaHei UI";margin-bottom:8px';
    h2.textContent = '横向 3 格、共 9 格；每格同一尺度。绿线=那条尾巴，浅点是脱钉点，圆环是钉。灰线=螺线。';
    wrap.appendChild(h2);

    var grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,392px);gap:8px';
    wrap.appendChild(grid);

    var CW = 392, CH = 330, pad = 14;
    var sc, ox, oy;
    (function fit() {
      var bw = Math.max(1e-6, bx1 - bx0), bh = Math.max(1e-6, by1 - by0);
      sc = Math.min((CW - pad * 2) / bw, (CH - pad * 2) / bh);
      ox = (CW - bw * sc) / 2; oy = (CH - bh * sc) / 2;
    })();
    function T(q) { return { x: ox + (q.x - bx0) * sc, y: oy + (by1 - q.y) * sc }; }

    function panel(idx, r) {
      var cell = document.createElement('div');
      cell.style.cssText = 'background:#191919;border:1px solid #2f2f2f;border-radius:4px;overflow:hidden';
      var cv = document.createElement('canvas');
      cv.width = CW * 2; cv.height = CH * 2;
      cv.style.cssText = 'width:' + CW + 'px;height:' + CH + 'px;display:block';
      cell.appendChild(cv);
      var g = cv.getContext('2d');
      g.scale(2, 2);

      g.strokeStyle = '#3b5b78'; g.lineWidth = 1;
      if (r.curve.length > 2) {
        g.beginPath();
        for (var i = 0; i < r.curve.length; i++) {
          var q = T(r.curve[i]); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y);
        }
        g.stroke();
      }
      var E = T(r.tg.E), C1 = T(r.tg.C1), C2 = T(r.tg.C2), Q = T(r.tg.P);
      g.strokeStyle = '#7ee787'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(E.x, E.y); g.bezierCurveTo(C1.x, C1.y, C2.x, C2.y, Q.x, Q.y); g.stroke();
      g.fillStyle = '#ffb454'; g.beginPath(); g.arc(E.x, E.y, 3.2, 0, 6.2832); g.fill();
      g.strokeStyle = idx === 0 ? '#7ee787' : '#9a9a9a'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(Q.x, Q.y, 5.5, 0, 6.2832); g.stroke();

      var cap = document.createElement('div');
      cap.style.cssText = 'padding:6px 8px;font:12px/1.55 "Microsoft YaHei UI";color:#9a9a9a;border-top:1px solid #262626';
      var rk = byMV.indexOf(r) + 1;
      cap.innerHTML = '<b style="color:' + (rk === 1 ? '#7ee787' : '#d8d8d8') + '">脱钉点 ' +
        (Math.round(r.cf * 1000) / 10) + '%　EMV 名次 ' + rk + '</b><br>EMVn ' + r.m.emvn.toExponential(2) +
        ' · E2n ' + r.m.e2n.toExponential(2) + ' · 总转向 ' + Math.round(r.turn) + '°';
      cell.appendChild(cap);
      grid.appendChild(cell);
    }
    // 不看前 9 名：判据单调时前 9 名全挤在同一端、九格长得一样。
    // 改成在整个 2%–50% 区间等距取 9 个，才看得出「形状随脱钉点怎么变」。
    var spread = [];
    for (var q = 0; q < rows.length; q += 6) spread.push(rows[q]);
    while (spread.length > 9) spread.pop();
    spread.forEach(function (r, i) { panel(i, r); });

    document.title = 'pin=' + Math.round(P.x) + ',' + Math.round(P.y) + ' n=' + rows.length +
      ' mv=' + byMV.slice(0, 9).map(function (r) { return Math.round(r.cf * 100); }).join('/') +
      ' e2=' + byE2.slice(0, 9).map(function (r) { return Math.round(r.cf * 100); }).join('/') +
      ' bbox=' + [bx0, by0, bx1, by1].map(Math.round).join(',') + ' curve=' + rows[0].curve.length;
  } catch (err) {
    document.title = 'GRID ERR: ' + err.message + ' @@ ' + String(err.stack || '').split('\n').slice(0,3).join(' | ');
  }
})();
</script>
"""


def build(src: str, query: str) -> str:
    html = src
    html = html.replace('href="css/', 'href="../../css/')
    html = html.replace('src="src/', 'src="../../src/')
    html = html.replace('src="js/', 'src="../../js/')
    seed = "<script>/*demo*/try{history.replaceState(null,'','?%s')}catch(e){}</script>\n" % query
    i = html.find("<script")
    assert i > 0
    html = html[:i] + seed + html[i:]
    j = html.rfind("</body>")
    assert j > 0
    return html[:j] + GRID_JS + html[j:]


def main() -> int:
    src = io.open(ROOT / "index.html", encoding="utf-8").read()
    OUT.mkdir(parents=True, exist_ok=True)
    out = OUT / "mvsgrid.html"
    io.open(out, "w", encoding="utf-8", newline="").write(build(src, "demo&family=arch&turns=3&arms=1&pin=tag"))
    print("写出", out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
