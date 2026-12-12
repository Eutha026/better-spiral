# -*- coding: utf-8 -*-
"""0.1.28 断言：把 [16] 组从「画板」换成「世界原点映射」。"""
import pathlib, sys

p = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\reltest.js")
s = p.read_text(encoding="utf-8")
start = s.index("  // ---- [16] fit 目标 = 画板 ∪ 参考 ∪ 螺线（0.1.27）")
end = s.index("  // ---- [15] 手柄主数据跟着钉的性质走（0.1.24）")
new = """  // ---- [16] 世界原点映射 + fit 只看内容（0.1.28：没有画板了）
  (function () {
    var st = bs.st;
    st.pinMode = 'none'; st.pin = null; st.ref = null; st.refOn = false; bs.buildSnap();
    st.center = { x: 0, y: 0 }; st.rEnd = 240; st.thetaV = 0; bs.draw();

    // 1) 往返：d2s → s2d 必须回到同一个文档坐标（四个象限各取一点）
    var pts = [[0, 0], [320, 180], [-450, 260], [120, -380], [0, -900]];
    var maxErr = 0;
    pts.forEach(function (q) {
      var s = bs.d2s(q[0], q[1]);
      var b = bs.s2d(s.x, s.y);
      maxErr = Math.max(maxErr, Math.hypot(b.x - q[0], b.y - q[1]));
    });
    ok('映射往返：d2s→s2d 回到原点', maxErr < 1e-6, 'maxErr=' + maxErr.toExponential(2));

    // 2) 各向同性：横竖 100pt 在屏幕上的长度必须相等（YFLIP 只翻方向，不改比例）
    var o0 = bs.d2s(0, 0), ox = bs.d2s(100, 0), oy = bs.d2s(0, 100);
    var lx = Math.hypot(ox.x - o0.x, ox.y - o0.y), ly = Math.hypot(oy.x - o0.x, oy.y - o0.y);
    ok('映射各向同性', Math.abs(lx - ly) < 1e-6,
      'x=' + lx.toFixed(4) + ' y=' + ly.toFixed(4));

    // 3) 原点在画布中心（fit 之前、没有任何内容时）
    st.ref = null; bs.fitView();
    var oc = bs.d2s(0, 0);
    ok('空画布：世界原点在画布中心',
      Math.abs(oc.x - bs.viewW() / 2) < 1.5 && Math.abs(oc.y - bs.viewH() / 2) < 1.5,
      '(' + oc.x.toFixed(1) + ',' + oc.y.toFixed(1) + ') vs (' +
      (bs.viewW() / 2).toFixed(1) + ',' + (bs.viewH() / 2).toFixed(1) + ')');

    // 4) fit：超界参考也必须被框进视野（现在只看内容）
    var far = 2600;
    st.ref = { sel: 1, paths: 1, anchors: 4, bounds: [far, 40, far + 300, 340],
      items: [{ kind: 'PathItem', label: 'far', bounds: [far, 40, far + 300, 340],
        paths: [{ pts: [[far, 40, 0, 0, 0, 0]], closed: false }] }] };
    st.refOn = true;
    bs.fitView();
    (function () {
      var p0 = bs.d2s(far, 40), p1 = bs.d2s(far + 300, 340);
      ok('fit：超界参考在视野内',
        p0.x > -1 && p0.y > -1 && p1.x < bs.viewW() + 1 && p1.y < bs.viewH() + 1,
        'x ' + p0.x.toFixed(0) + '→' + p1.x.toFixed(0) + ' / y ' + p0.y.toFixed(0) + '→' + p1.y.toFixed(0));
    })();

    // 5) 只有一个点的退化参考：不该让 zoom 爆掉
    st.ref = { sel: 1, paths: 1, anchors: 1, bounds: [10, 10, 10, 10],
      items: [{ kind: 'PathItem', label: 'dot', bounds: [10, 10, 10, 10],
        paths: [{ pts: [[10, 10, 0, 0, 0, 0]], closed: false }] }] };
    bs.fitView();
    ok('fit：退化参考不炸', isFinite(bs.zoom()) && bs.zoom() > 0 && bs.zoom() < 61,
      'zoom=' + bs.zoom().toFixed(3));
  })();

"""
s = s[:start] + new + s[end:]
p.write_text(s, encoding="utf-8")
print("ok reltest [16]")
