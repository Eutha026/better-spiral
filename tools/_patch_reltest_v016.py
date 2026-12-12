# -*- coding: utf-8 -*-
"""修 reltest.js 里三处测试口径错误（不是被测代码的问题）。"""
import sys, pathlib

P = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\reltest.js")
t = P.read_text(encoding="utf-8")

pairs = []

pairs.append(("""    var s2 = bs.solve(bs.makeOpt());
    var ang1 = Math.atan2(s2.pin.P.y - C0.y, s2.pin.P.x - C0.x);""",
"""    var s2 = bs.solve(bs.makeOpt());
    var ang1 = Math.atan2(s2.pin.P.y - st.center.y, s2.pin.P.x - st.center.x);"""))

pairs.append(("""    var dxy = bs.s2d(pc.x + 40 - rect().left, pc.y + 20 - rect().top);
    var dv = bs.s2d(pc.x - rect().left, pc.y - rect().top);
    var dx = Math.round(dxy.x - dv.x), dy = Math.round(dxy.y - dv.y);
    ok('拖圆心 = 整体平移（跟手）', Math.abs(st.center.x - (C0.x + dx)) < 0.4 && Math.abs(st.center.y - (C0.y + dy)) < 0.4,
      '中心 (' + st.center.x.toFixed(2) + ',' + st.center.y.toFixed(2) + ')');
    ok('拖圆心：半径不变', Math.abs(st.rEnd - R0) < 0.4, 'rEnd=' + st.rEnd.toFixed(2));
    ok('拖圆心：相对钉跟着走', d2(st.pin, { x: pin1.x + dx, y: pin1.y + dy }) < 0.01);""",
"""    // 浏览器会把 MouseEvent 的 clientX/Y 取整，所以「跟手」只能比到 1pt 量级
    var dxy = bs.s2d(pc.x + 40 - rect().left, pc.y + 20 - rect().top);
    var dv = bs.s2d(pc.x - rect().left, pc.y - rect().top);
    var dx = dxy.x - dv.x, dy = dxy.y - dv.y;
    ok('拖圆心 = 整体平移（跟手）', Math.abs(st.center.x - (C0.x + dx)) < 1.5 && Math.abs(st.center.y - (C0.y + dy)) < 1.5,
      '中心 (' + st.center.x.toFixed(2) + ',' + st.center.y.toFixed(2) + ') 期望 Δ(' + dx.toFixed(1) + ',' + dy.toFixed(1) + ')');
    ok('拖圆心：半径不变', Math.abs(st.rEnd - R0) < 0.01, 'rEnd=' + st.rEnd.toFixed(2));
    ok('拖圆心：相对钉跟着走', d2(st.pin, { x: pin1.x + (st.center.x - C0.x), y: pin1.y + (st.center.y - C0.y) }) < 1e-6);"""))

pairs.append(("""    var arm = bs.draw && null;
    var mid = (function () {
      var a = window.__bs;
      var sol = a.solve(a.makeOpt());
      // 用第一条臂的第 2 个锚点当「曲线上的一点」
      return { x: st.center.x + 0.4 * st.rEnd * Math.cos(st.thetaV), y: st.center.y + 0.4 * st.rEnd * Math.sin(st.thetaV) };
    })();""",
"""    // 阿基米德：r = rEnd·(θ/θ_end)，θ 从圆心向外到 thetaV。取 70% 处那一点。
    var mid = (function () {
      var f = 0.7, off = 2 * Math.PI * st.turns * (1 - f);
      var a = st.thetaV - off;
      return { x: st.center.x + f * st.rEnd * Math.cos(a), y: st.center.y + f * st.rEnd * Math.sin(a) };
    })();"""))

pairs.append(("""    down(pm); move({ x: pm.x + 30, y: pm.y + 0 }); up({ x: pm.x + 30, y: pm.y + 0 });
    ok('拖曲线中间任意位置 = 平移', Math.abs(st.center.x - before.x) > 20 && Math.abs(st.rEnd - R0) < 0.4,
      '中心 x ' + before.x.toFixed(1) + ' → ' + st.center.x.toFixed(1) + ' · rEnd=' + st.rEnd.toFixed(2));""",
"""    down(pm); move({ x: pm.x + 30, y: pm.y + 0 }); up({ x: pm.x + 30, y: pm.y + 0 });
    ok('拖曲线中间任意位置 = 平移', Math.abs(st.center.x - before.x) > 20 && Math.abs(st.rEnd - R0) < 0.01,
      '中心 x ' + before.x.toFixed(1) + ' → ' + st.center.x.toFixed(1) + ' · rEnd=' + st.rEnd.toFixed(2));"""))

for old, new in pairs:
    if t.count(old) != 1:
        print("FAIL hits=%d <<%s>>" % (t.count(old), old.splitlines()[0][:50])); sys.exit(1)
    t = t.replace(old, new, 1)
P.write_text(t, encoding="utf-8")
print("ok reltest.js fixed", len(pairs))
