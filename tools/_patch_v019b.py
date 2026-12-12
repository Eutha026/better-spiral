# -*- coding: utf-8 -*-
"""0.1.19 第二批：核里放开 C2 长度上下限 + 断言页补 7 条。"""
import pathlib, sys

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
CORE, RT = ROOT / "src" / "spiral-core.js", ROOT / "test" / "reltest.js"

def load(p):
    raw = p.read_bytes(); crlf = b"\r\n" in raw
    return (raw.decode("utf-8").replace("\r\n", "\n") if crlf else raw.decode("utf-8")), crlf

def save(p, t, crlf):
    if crlf: t = t.replace("\n", "\r\n")
    p.write_bytes(t.encode("utf-8"))

def rep(t, old, new, tag):
    if t.count(old) != 1:
        print("FAIL %-6s hits=%d" % (tag, t.count(old))); sys.exit(1)
    return t.replace(old, new, 1)

core, a = load(CORE)
core = rep(core, "    var k2 = c2.k == null ? 1 / 3 : clamp(c2.k, 0.02, 3);",
                 "    // 0.1.19：长度上下限放开（曲线怎样是用户的自由），只挡住负数\n"
                 "    var k2 = c2.k == null ? 1 / 3 : Math.max(0, c2.k);", "C12")
save(CORE, core, a)

rt, b = load(RT)
NEW = """
    /* ---------------- 八、0.1.19：删死区 / C2 一维 / 双击复位 ---------------- */
    reset(); bs.enterAdjust();
    var pA = { x: st.pin.x, y: st.pin.y };
    var farP = at(pA.x + 55, pA.y + 55);
    down(farP); up(farP);
    ok('调节态点空白 = 无操作', d2(st.pin, pA) < 1e-9,
      '钉 (' + st.pin.x.toFixed(2) + ',' + st.pin.y.toFixed(2) + ')');

    st.c2Lock = true; st.c2Ray = st.c2.ang; st.c2Free = false;
    var tgA = bs.tmpSol().pin;
    var k0 = st.c2.k, angA = st.c2.ang;
    var ux0 = (tgA.C2.x - tgA.P.x) / tgA.d, uy0 = (tgA.C2.y - tgA.P.y) / tgA.d;
    var sC2 = at(tgA.C2.x, tgA.C2.y);
    down(sC2);
    move(at(tgA.P.x + ux0 * tgA.d * (k0 * 1.5), tgA.P.y + uy0 * tgA.d * (k0 * 1.5)));
    up(sC2);
    ok('一维拖动：方向不变、只改长度',
      Math.abs(st.c2.ang - angA) < 1e-9 && st.c2.k > k0 * 1.2,
      'k ' + k0.toFixed(3) + '→' + st.c2.k.toFixed(3));

    st.c2Free = false;
    var tgB = bs.tmpSol().pin;
    var sB = at(tgB.C2.x, tgB.C2.y);
    down(sB);
    move({ x: sB.x - (tgB.C2.y - tgB.P.y) / tgB.d * 30, y: sB.y + (tgB.C2.x - tgB.P.x) / tgB.d * 30 });
    ok('垂直拉出 30px 破锁', st.c2Free === true, 'c2Free=' + st.c2Free);
    up(sB);

    st.c2 = { k: 2.4, ang: st.c2.ang }; bs.draw();
    var tgC = bs.tmpSol().pin;
    dbl(at(tgC.C2.x, tgC.C2.y));
    ok('双击手柄 = 长度复位 1/3', Math.abs(st.c2.k - 1 / 3) < 1e-9, 'k=' + st.c2.k.toFixed(4));

    var tgD = bs.tmpSol().pin;
    var angD = st.c2.ang, kD = st.c2.k;
    var sE = at(tgD.E.x, tgD.E.y);
    down(sE);
    move(at(st.center.x + (tgD.E.x - st.center.x) * 0.92,
            st.center.y + (tgD.E.y - st.center.y) * 0.92));
    up(sE);
    ok('拖切点后方向重算、长度保留',
      Math.abs(st.c2.ang - angD) > 1e-7 && Math.abs(st.c2.k - kD) < 1e-9,
      'Δang=' + (st.c2.ang - angD).toExponential(1) + ' k=' + st.c2.k.toFixed(4));

    var prm = bs.curParams();
    var hasC2 = !!(prm && prm.pin && prm.pin.c2 && isFinite(prm.pin.c2.k));
    ok('预设里记着 c2 比例', hasC2, hasC2 ? ('k=' + prm.pin.c2.k.toFixed(3)) : 'missing');
    bs.exitAdjust();
"""
rt = rep(rt, "  })();\n\n  out.textContent", NEW + "  })();\n\n  out.textContent", "C13")
save(RT, rt, b)
print("OK  core clamp + reltest 7 条")
