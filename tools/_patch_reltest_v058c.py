# -*- coding: utf-8 -*-
# 0.5.8：加两条断言——相对钉拖脱钉点时手柄不动；自动选点之后偏移被冻结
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

ANCHOR = """    ok('相对钉：拖钉后手柄同样只跟着钉平移', ddR < 0.5, 'Δ=' + ddR.toExponential(1));
"""
ADD = """    ok('相对钉：拖钉后手柄同样只跟着钉平移', ddR < 0.5, 'Δ=' + ddR.toExponential(1));

    // 0.5.8 主症状：相对钉拖脱钉点时，手柄以前跟着 P→E 弦转，于是自动选点把它甩出画布
    var tgE2 = bs.tmpSol().pin;
    var c2e0 = { x: st.c2Abs.x, y: st.c2Abs.y };
    var sE2 = at(tgE2.E.x, tgE2.E.y);
    var eTgt = at(st.center.x + (tgE2.E.x - st.center.x) * 0.86,
                  st.center.y + (tgE2.E.y - st.center.y) * 0.86);
    down(sE2); move(eTgt); up(eTgt);
    var ddE = Math.hypot(st.c2Abs.x - c2e0.x, st.c2Abs.y - c2e0.y);
    ok('相对钉：拖脱钉点时手柄不动', ddE < 0.5, 'Δ=' + ddE.toExponential(1));

    // 自动选点会把脱钉点整个搬走：手柄复位成默认之后必须重新冻结，而不是继续跟着弦转
    bs.autoCut();
    var offA = { dx: st.c2Abs.x - st.pin.x, dy: st.c2Abs.y - st.pin.y };
    var tgE3 = bs.tmpSol().pin;
    var sE3 = at(tgE3.E.x, tgE3.E.y);
    var eTgt3 = at(st.center.x + (tgE3.E.x - st.center.x) * 0.86,
                   st.center.y + (tgE3.E.y - st.center.y) * 0.86);
    down(sE3); move(eTgt3); up(eTgt3);
    var ddZ = Math.hypot((st.c2Abs.x - st.pin.x) - offA.dx, (st.c2Abs.y - st.pin.y) - offA.dy);
    ok('自动选点之后：手柄重新冻结（拖切点仍不动）', ddZ < 0.5, 'Δ=' + ddZ.toExponential(1));
"""

S = sub(S, "add.058", ANCHOR, ADD)
save(T, S)
print("OK")
