# -*- coding: utf-8 -*-
"""把 [lead] 的 B 复现插进 reltest.js 的汇总行之前（可重复运行：先摘旧块再插）。
   只插入，不删改任何现有断言。"""
import pathlib

P = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\reltest.js")
s = P.read_text(encoding="utf-8")
MARK = "  var onlyFail = L.filter(function (x)"
assert MARK in s, "找不到插入点"

start = s.find("  // ===== [lead] 任务 B")
if start >= 0:
    end = s.find(MARK, start)
    assert end > start
    s = s[:start] + s[end:]

PROBE = r'''  // ===== [lead] 任务 B：同一颗钉、同一帧，手柄的两个来源是否给出不同坐标 =====
  // 来源：handleDoc()（对外真值，文档坐标）/ st.c2Abs（字段自称文档坐标）/
  //       本帧解 sol.pins[k].C2（臂 0 坐标）/ pins[j].c2Off（臂 0，解算器读的那份）
  (function () {
    var st = bs.st, n = 3, k = 1;
    function fmt(q) { return q ? (q.x.toFixed(2) + ',' + q.y.toFixed(2)) : 'null'; }
    function gap(a, b) { return (a && b) ? Math.hypot(a.x - b.x, a.y - b.y) : -1; }
    function note(nm, x) { L.push('NOTE  ' + nm + (x ? ('   ' + x) : '')); }
    function painted() {
      var sg = bs.sol(), t = sg && sg.pins && sg.pins[st.pinIdx];
      return (t && t.C2) ? bs.armPoint(t.C2, st.pinIdx, n, { thetaV: st.thetaV }) : null;
    }
    // 同一帧、同一颗钉：两份真值（都换到臂 0 系）差多少
    function twoTruths() {
      var rows = [];
      for (var j = 0; j < n; j++) {
        var pj = st.pins[j];
        if (!pj) { rows.push('j' + j + ':无钉'); continue; }
        var baseJ = (st.pinKind === 'abs' && pj.pinAbs)
          ? bs.invArmPoint(pj.pinAbs, j, n, { thetaV: st.thetaV })
          : bs.pinFromRel(pj.rel);
        var alt = pj.c2Abs ? bs.invArmPoint(pj.c2Abs, j, n, { thetaV: st.thetaV }) : null;
        var off = (baseJ && pj.c2Off) ? { x: baseJ.x + pj.c2Off.dx, y: baseJ.y + pj.c2Off.dy } : null;
        rows.push('j' + j + '=' + gap(alt, off).toFixed(3));
      }
      return rows.join(' ');
    }

    st.multi = true; st.pinMode = 'tag'; st.arms = n; st.center = { x: 0, y: 0 };
    st.rEnd = 250; st.thetaV = 0.6; st.turns = 3; st.family = 'arch'; st.density = 8;
    st.ref = null; st.pinKind = 'rel'; st.pins = null; st.pinIdx = k; st.cutFrac = 0.2;
    st.adjust = true;
    bs.draw(); bs.draw();

    var sol = bs.tmpSol(), tg = sol && sol.pins && sol.pins[k];
    if (!tg || tg.mode !== 'tag') { note('[lead] B 前置失败：没有 tag 解'); return; }

    var H = bs.handleDoc();
    var A = st.c2Abs ? { x: st.c2Abs.x, y: st.c2Abs.y } : null;
    var W = bs.armPoint(tg.C2, k, n, { thetaV: st.thetaV });
    note('[lead] B1 静止帧 rel k=' + k + '/' + n,
         'handleDoc=' + fmt(H) + ' c2Abs=' + fmt(A) + ' 解C2=' + fmt(W) +
         ' Δ(c2Abs,解)=' + gap(A, W).toFixed(3) + ' | 两真值差: ' + twoTruths());

    // 用户路径：抓住手柄那一瞬（不移动鼠标）。applyGrip 先把文档坐标换成臂 0 坐标，再叫 setC2。
    st.grip = 'c2';
    bs.applyGrip({ x: H.x, y: H.y });
    var A2 = st.c2Abs ? { x: st.c2Abs.x, y: st.c2Abs.y } : null;
    var H2 = bs.handleDoc();
    bs.draw(); var H3 = bs.handleDoc();
    bs.draw(); var H4 = bs.handleDoc();
    note('[lead] B2 原地抓一下 rel',
         '抓点=' + fmt(H) + ' 抓后方块=' + fmt(painted()) + ' Δ=' + gap(painted(), H).toFixed(3) +
         ' | c2Abs=' + fmt(A2) + ' handleDoc=' + fmt(H2) + ' Δ=' + gap(A2, H2).toFixed(3) +
         ' | 帧间=' + gap(H3, H4).toExponential(2));

    // 对照：同一份状态，改用「文档坐标」直接叫 setC2（不动 applyGrip）
    bs.setC2({ x: H.x, y: H.y }); bs.draw();
    note('[lead] B3 对照 直接 setC2(文档坐标)', '方块=' + fmt(painted()) + ' Δ=' + gap(painted(), H).toFixed(3));

    // 切绝对，先量一次两真值（没抓过），再抓一次
    bs.setPinKind('abs'); bs.draw(); bs.draw();
    var H5 = bs.handleDoc();
    note('[lead] B0 切绝对后、未抓', '两真值差: ' + twoTruths() + ' 方块=' + fmt(painted()));
    bs.applyGrip({ x: H5.x, y: H5.y });
    bs.draw();
    var P5 = painted();
    note('[lead] B4 原地抓一下 abs',
         '抓点=' + fmt(H5) + ' 抓后方块=' + fmt(P5) + ' Δ=' + gap(P5, H5).toFixed(3) +
         ' | 两真值差: ' + twoTruths());
    bs.draw(); var P6 = painted();
    note('[lead] B5 abs 连画两帧 方块是否跳', '帧间Δ=' + gap(P5, P6).toExponential(2));

    // 连抓三次：每次都在当前方块的位置按下去
    var walk = [], cur = painted() || H5;
    for (var t = 0; t < 4; t++) {
      bs.applyGrip({ x: cur.x, y: cur.y });
      bs.draw();
      cur = painted() || cur;
      walk.push(fmt(cur));
    }
    note('[lead] B8 当前方块位置连抓四次 abs', walk.join(' → '));

    // 扫一遍常见操作：每次操作后连画两帧，看手柄有没有在两处之间来回
    var seq = [
      ['setPinAt+5', function () { bs.setPinAt({ x: st.pin.x + 5, y: st.pin.y }); }],
      ['setPinAt+20', function () { bs.setPinAt({ x: st.pin.x + 20, y: st.pin.y + 3 }); }],
      ['切相对', function () { bs.setPinKind('rel'); }],
      ['切绝对', function () { bs.setPinKind('abs'); }],
      ['切臂2', function () { bs.switchPinIdx(2); }],
      ['切回臂1', function () { bs.switchPinIdx(1); }]
    ];
    var worst = 0, worstName = '';
    for (var i = 0; i < seq.length; i++) {
      try { seq[i][1](); } catch (e) { note('[lead] B6 操作抛错 ' + seq[i][0], String(e && e.message)); continue; }
      bs.draw(); var c1 = painted();
      bs.draw(); var c2 = painted();
      var g = gap(c1, c2);
      if (g > worst) { worst = g; worstName = seq[i][0]; }
    }
    note('[lead] B6 六种操作后连画两帧的最大帧间位移', worst.toExponential(2) + '（' + worstName + '）');
  })();

'''

s = s.replace(MARK, PROBE + MARK, 1)
P.write_text(s, encoding="utf-8")
print("PATCHED", P, len(s))
