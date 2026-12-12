# -*- coding: utf-8 -*-
import io, sys
P = 'test/reltest.js'
def rd(p):
    with io.open(p, 'r', encoding='utf-8', newline='') as f:
        return f.read().replace('\r\n', '\n')
def wr(p, s):
    with io.open(p, 'w', encoding='utf-8', newline='') as f:
        f.write(s.replace('\n', '\r\n'))
s = rd(P)
old = "  var onlyFail = L.filter(function (x) {"
assert s.count(old) == 1, s.count(old)
NEW = r"""  // ===== [19] 0.5.3 多钉：初始对称 / 长按拆开 / 滑动条 / 绝对钉拖 E / 最直 =====
  (function () {
    bs.st.pinMode = 'tag'; bs.st.arms = 3; bs.st.pins = [];
    bs.st.pinRel = { rRatio: 0.55, angDeg: 0 }; bs.st.cutFrac = 0.2;
    bs.syncPin(); bs.draw();
    ok('初始对称：三条臂共用同一个钉对象',
      bs.st.pins.length === 3 && bs.st.pins[0] === bs.st.pins[1] && bs.st.pins[1] === bs.st.pins[2],
      'pins=' + bs.st.pins.length + ' 同引用=' + (bs.st.pins[0] === bs.st.pins[1]));
    ok('初始对称：三颗都标成对称', bs.pinLinked(0) && bs.pinLinked(1) && bs.pinLinked(2),
      'L=' + [0, 1, 2].map(function (k) { return bs.pinLinked(k) ? 1 : 0; }).join(''));

    // 改一颗 = 全改
    bs.st.pinIdx = 0; bs.st.cutFrac = 0.31; bs.syncPin(); bs.draw();
    ok('对称组：改一颗等于三颗一起改',
      Math.abs(bs.st.pins[1].cutFrac - 0.31) < 1e-9 && Math.abs(bs.st.pins[2].cutFrac - 0.31) < 1e-9,
      'p0=' + bs.st.pins[0].cutFrac.toFixed(3) + ' p2=' + bs.st.pins[2].cutFrac.toFixed(3));

    // 拆开第 2 颗
    var before = bs.st.pins[1].cutFrac;
    var r1 = bs.togglePinLink(1);
    ok('长按：拆开第 2 颗后不再共用对象',
      r1 === false && bs.st.pins[1] !== bs.st.pins[0] && !bs.pinLinked(1) && Math.abs(bs.st.pins[1].cutFrac - before) < 1e-9,
      'linked=' + bs.pinLinked(1) + ' 拆开前值=' + before.toFixed(3) + ' 拆开后=' + bs.st.pins[1].cutFrac.toFixed(3));

    // 拆开后只动自己
    bs.st.pinIdx = 1; bs.st.cutFrac = 0.44; bs.syncPin(); bs.draw();
    ok('拆开后：改它不影响第 1 颗',
      Math.abs(bs.st.pins[1].cutFrac - 0.44) < 1e-9 && Math.abs(bs.st.pins[0].cutFrac - 0.31) < 1e-9,
      'p1=' + bs.st.pins[1].cutFrac.toFixed(3) + ' p0=' + bs.st.pins[0].cutFrac.toFixed(3));

    // 装回
    var r2 = bs.togglePinLink(1);
    ok('长按：再按一次装回对称组',
      r2 === true && bs.st.pins[1] === bs.st.pins[0] && bs.pinLinked(1) && Math.abs(bs.st.pins[1].cutFrac - 0.31) < 1e-9,
      'linked=' + bs.pinLinked(1) + ' 值=' + bs.st.pins[1].cutFrac.toFixed(3));

    // 绝对钉拖 E 必须写回 cutFrac
    bs.st.pinIdx = 0; bs.st.pinRel = { rRatio: 0.55, angDeg: 0 }; bs.st.cutFrac = 0.2;
    bs.syncPin(); bs.setPinKind('abs'); bs.draw();
    var g0 = bs.gripPts();
    var c0 = bs.st.center, rr = Math.hypot(g0.e.x - c0.x, g0.e.y - c0.y);
    var a0 = Math.atan2(g0.e.y - c0.y, g0.e.x - c0.x);
    var cfOld = bs.st.pins[0].cutFrac;
    bs.st.grip = 'e';
    bs.applyGrip({ x: c0.x + rr * Math.cos(a0 + 0.06), y: c0.y + rr * Math.sin(a0 + 0.06) });
    bs.syncPin();
    ok('绝对钉：拖切点会写回脱钉点（0.5.2 的 bug）',
      Math.abs(bs.st.pins[0].cutFrac - cfOld) > 1e-6,
      '旧=' + cfOld.toFixed(4) + ' 新=' + bs.st.pins[0].cutFrac.toFixed(4));

    // 最直：达标解里取最小转向
    bs.setPinKind('rel'); bs.st.cutFrac = 0.2; bs.syncPin(); bs.draw();
    var sc = bs.cutScan();
    var feas = (sc.rows || []).filter(function (x) { return x.turn <= 60; });
    var minT = Math.min.apply(null, feas.map(function (x) { return x.turn; }));
    ok('自动选点：取的是达标解里最直的那条',
      !!sc.ok && Math.abs(sc.turn - minT) < 1e-6,
      '选中=' + (sc.turn == null ? 'null' : sc.turn.toFixed(2)) + '° 达标中最小=' + minT.toFixed(2) + '°');

    // 滑动条
    var row = document.getElementById('row-pinlist');
    var chips = document.querySelectorAll('#pin-list .pchip');
    ok('滑动条：三臂时出现，三颗各一格，当前那格高亮',
      row && row.hidden === false && chips.length === 3 &&
      chips[bs.st.pinIdx].className.indexOf('on') >= 0,
      'hidden=' + (row ? row.hidden : 'null') + ' chips=' + chips.length);
    var prevIdx = bs.st.pinIdx;
    chips[2].click();
    ok('滑动条：点第 3 格切到第 3 条臂',
      bs.st.pinIdx === 2 && bs.st.adjust === true,
      'pinIdx ' + prevIdx + ' → ' + bs.st.pinIdx + ' adjust=' + bs.st.adjust);
    ok('滑动条：切换后高亮跟着走',
      document.querySelectorAll('#pin-list .pchip')[2].className.indexOf('on') >= 0,
      'chips[2].on=' + (document.querySelectorAll('#pin-list .pchip')[2].className.indexOf('on') >= 0));
    bs.exitAdjust(); bs.draw();
  })();

"""
s = s.replace(old, NEW + old)
wr(P, s)
print('OK reltest patched')
