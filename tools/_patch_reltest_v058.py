# -*- coding: utf-8 -*-
# 0.5.8：两条手柄语义变了（手柄跟着钉走），改写断言；第三处加诊断信息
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
        print(old[:300])
        sys.exit(1)
    print("ok   [%s]" % name)
    return s.replace(old, new)


S = load(T)

S = sub(S, "abs.dragPin",
        "    ok('绝对钉：拖钉时手柄不动', Math.hypot(st.c2Abs.x - c2a.x, st.c2Abs.y - c2a.y) < 0.5,\n"
        "      'Δ=' + Math.hypot(st.c2Abs.x - c2a.x, st.c2Abs.y - c2a.y).toExponential(1));",
        "    // 0.5.8：手柄 = 钉 + 固定偏移 → 钉怎么动它怎么动，偏移不变\n"
        "    var mvA = { x: st.pin.x - pA.x, y: st.pin.y - pA.y };\n"
        "    var ddA = Math.hypot((st.c2Abs.x - c2a.x) - mvA.x, (st.c2Abs.y - c2a.y) - mvA.y);\n"
        "    ok('绝对钉：拖钉时手柄跟着钉平移（偏移不变）', ddA < 0.5, 'Δ=' + ddA.toExponential(1));")

S = sub(S, "rel.dragPin",
        "    down(sR); move(at(tgR.P.x + 22, tgR.P.y - 14)); up(at(tgR.P.x + 22, tgR.P.y - 14));\n"
        "    ok('相对钉：拖钉后比例角度不变', Math.abs(st.c2.k - kR0) < 1e-6 && Math.abs(st.c2.ang - aR0) < 1e-6,\n"
        "      'k=' + st.c2.k.toFixed(4) + ' ang=' + (st.c2.ang * 180 / Math.PI).toFixed(2) + '°');",
        "    var c2r0 = { x: st.c2Abs.x, y: st.c2Abs.y };\n"
        "    down(sR); move(at(tgR.P.x + 22, tgR.P.y - 14)); up(at(tgR.P.x + 22, tgR.P.y - 14));\n"
        "    var mvR = { x: st.pin.x - tgR.P.x, y: st.pin.y - tgR.P.y };\n"
        "    var ddR = Math.hypot((st.c2Abs.x - c2r0.x) - mvR.x, (st.c2Abs.y - c2r0.y) - mvR.y);\n"
        "    ok('相对钉：拖钉后手柄同样只跟着钉平移', ddR < 0.5, 'Δ=' + ddR.toExponential(1));")

S = sub(S, "axis.diag",
        "      'Δ=' + Math.hypot(st.c2Abs.x - expC.x, st.c2Abs.y - expC.y).toFixed(3));",
        "      'Δ=' + Math.hypot(st.c2Abs.x - expC.x, st.c2Abs.y - expC.y).toFixed(3) +\n"
        "      ' ctrl=' + st.ctrlNow + ' axis=' + JSON.stringify(st.c2Axis) +\n"
        "      ' off=' + JSON.stringify(st.c2Off) + ' pin=(' + st.pin.x.toFixed(2) + ',' + st.pin.y.toFixed(2) + ')');")

save(T, S)
print("OK")
