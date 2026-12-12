# -*- coding: utf-8 -*-
# 0.5.8：把「拖手柄」那条断言改成落在 12px 滞后带内再拖（原来横跨 10.6pt 早就出带了）
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.join(ROOT, "test", "reltest.js")


def load(p):
    with io.open(p, "r", encoding="utf-8", newline="") as f:
        return f.read().replace("\r\n", "\n")


def save(p, s):
    with io.open(p, "w", encoding="utf-8", newline="") as f:
        f.write(s.replace("\n", "\r\n"))


def sub(s, name, old, new):
    if s.count(old) != 1:
        print("MISS [%s] found=%d" % (name, s.count(old)))
        sys.exit(1)
    print("ok   [%s]" % name)
    return s.replace(old, new)


S = load(T)

OLD = """    // 拖手柄：落在光标处
    var tgC = bs.tmpSol().pin;
    var sC2 = at(tgC.C2.x, tgC.C2.y);
    var wantPx = at(tgC.C2.x + 14, tgC.C2.y + 9);
    var rc0 = rect();
    // clientX/Y 是整数：期望值必须用取整后的像素换回文档，否则小缩放下 1px≈2pt 会误报
    var want = bs.s2d(Math.round(wantPx.x) - rc0.left, Math.round(wantPx.y) - rc0.top);
    var kBefore = st.c2.k;
    down(sC2); move(wantPx); up(wantPx);
    // 有了方向锁之后，手柄落在「光标在长轴上的投影」，不再是光标本身
    var ux2 = tgC.C2.x - tgC.P.x, uy2 = tgC.C2.y - tgC.P.y;
    var ul2 = Math.hypot(ux2, uy2) || 1; ux2 /= ul2; uy2 /= ul2;
    var al2 = (want.x - tgC.P.x) * ux2 + (want.y - tgC.P.y) * uy2;
    var expC = { x: tgC.P.x + ux2 * al2, y: tgC.P.y + uy2 * al2 };
"""

NEW = """    // 拖手柄：光标必须落在 12 屏幕像素的滞后带内，才会被投影回长轴。
    // 旧写法横向挪 14/9 文档单位 ≈ 10.6pt，在 2px/pt 下就是 21px，早就出带了
    var tgC = bs.tmpSol().pin;
    var sC2 = at(tgC.C2.x, tgC.C2.y);
    var kBefore = st.c2.k;
    var ux2 = tgC.C2.x - tgC.P.x, uy2 = tgC.C2.y - tgC.P.y;
    var ul2 = Math.hypot(ux2, uy2) || 1; ux2 /= ul2; uy2 /= ul2;
    var scPx = bs.d2s(1, 0).x - bs.d2s(0, 0).x || 1;      // 屏幕像素 / 文档单位
    var al0 = (tgC.C2.x - tgC.P.x) * ux2 + (tgC.C2.y - tgC.P.y) * uy2;
    var perp = 6 / scPx;                                   // 横向 6 屏幕像素，稳在带内
    var wDoc = { x: tgC.P.x + ux2 * (al0 + 13) - uy2 * perp,
                 y: tgC.P.y + uy2 * (al0 + 13) + ux2 * perp };
    var wPx = at(wDoc.x, wDoc.y);
    down(sC2); move(wPx); up(wPx);
    var al2 = (wDoc.x - tgC.P.x) * ux2 + (wDoc.y - tgC.P.y) * uy2;
    var expC = { x: tgC.P.x + ux2 * al2, y: tgC.P.y + uy2 * al2 };
"""

S = sub(S, "handleDrag", OLD, NEW)

S = sub(S, "handleDiag",
        "      'Δ=' + Math.hypot(st.c2Abs.x - expC.x, st.c2Abs.y - expC.y).toFixed(3) +\n"
        "      ' ctrl=' + st.ctrlNow + ' axis=' + JSON.stringify(st.c2Axis) +\n"
        "      ' off=' + JSON.stringify(st.c2Off) + ' pin=(' + st.pin.x.toFixed(2) + ',' + st.pin.y.toFixed(2) + ')');",
        "      'Δ=' + Math.hypot(st.c2Abs.x - expC.x, st.c2Abs.y - expC.y).toFixed(3) +\n"
        "      ' scPx=' + scPx.toFixed(3) + ' perpPx=' + (perp * scPx).toFixed(1));")

save(T, S)
print("OK")
