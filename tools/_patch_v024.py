# -*- coding: utf-8 -*-
"""0.1.24：手柄的主数据跟着钉的性质走（相对钉=k/ang，绝对钉=文档坐标）。"""
import sys, pathlib

M = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
H = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\index.html")
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")


def rep(old, new, n=1):
    global t
    got = t.count(old)
    if got != n:
        print("FAIL hits=%d for %r" % (got, old[:60])); sys.exit(1)
    t = t.replace(old, new, n)


# ---- 1) state：加相对主数据
rep("""  c2Abs: null,                   // 运行时真值：手柄的文档坐标（拖钉/拖切点时它不动）""",
    """  c2Abs: null,                   // 绝对钉的真值：手柄的文档坐标
  c2Rel: { k: 1 / 3, ang: 0 },   // 相对钉的真值：手柄相对 P→E 弦的比例与夹角""")

# ---- 2) 删掉 c2Run（改成求解后的归一，见 draw$）
rep("""/** 每帧：c2Abs → st.c2；没有 c2Abs 就先按当前解冻一次 */
function c2Run() {
  if (st.pinMode !== 'tag' || !st.pin) return;
  var tg = TMP.sol && TMP.sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  if (!st.c2Abs || st.c2Restore) {
    var k = st.c2Restore ? st.c2Restore.k : (st.c2 ? st.c2.k : 1 / 3);
    var ang = st.c2Restore ? st.c2Restore.ang : (st.c2 ? st.c2.ang : 0);
    st.c2Abs = c2PointAt(st.pin, tg.E, k, ang);
    st.c2Restore = null;
  }
  if (!st.c2Abs) return;
  var dx = tg.E.x - st.pin.x, dy = tg.E.y - st.pin.y, d = Math.hypot(dx, dy);
  if (!(d > 1e-9)) return;
  var bx = dx / d, by = dy / d;
  var ux = st.c2Abs.x - st.pin.x, uy = st.c2Abs.y - st.pin.y;
  var ul = Math.hypot(ux, uy);
  st.c2 = { k: ul / d, ang: Math.atan2(bx * uy - by * ux, bx * ux + by * uy) };
}""",
"""/** 解完之后归一：相对钉让手柄跟着本体走；绝对钉把手柄钉死在文档坐标里（必要时补解一次） */
function c2AfterSolve(o, sol) {
  if (st.pinMode !== 'tag' || !sol || !sol.pin || sol.pin.mode !== 'tag' || !sol.pin.d) return sol;
  var tg = sol.pin;
  if (st.c2Restore) {                       // 预设载入：相对量优先
    st.c2Rel = { k: st.c2Restore.k, ang: st.c2Restore.ang };
    if (st.pinKind === 'abs') st.c2Abs = c2PointAt(tg.P, tg.E, st.c2Rel.k, st.c2Rel.ang);
    st.c2Restore = null;
  }
  if (st.pinKind === 'abs' && st.c2Abs) {
    var px = st.c2Abs.x - tg.P.x, py = st.c2Abs.y - tg.P.y;
    var ll = Math.hypot(px, py);
    var k2 = ll / tg.d;
    var a2 = ll < 1e-9 ? 0 : c2AngleTo(tg.P, tg.E, px / ll, py / ll);
    st.c2 = { k: k2, ang: a2 };
    st.c2Rel = { k: k2, ang: a2 };
    // 补解一次：让解出来的 C2 正好落在 c2Abs 上（否则用的是上一帧的 P/E）
    var dP = Math.hypot(tg.P.x - o.cx - (o.pin.x - o.cx), tg.P.y - o.cy - (o.pin.y - o.cy));
    if (dP > 1e-9) {
      o.pin = { mode: 'tag', x: tg.P.x, y: tg.P.y, cutFrac: o.pin.cutFrac, c2: { k: k2, ang: a2 } };
      sol = S.solve(o);
    }
  } else {
    st.c2 = { k: st.c2Rel.k, ang: st.c2Rel.ang };
    if (sol.pin.C2) st.c2Abs = { x: sol.pin.C2.x, y: sol.pin.C2.y };
  }
  return sol;
}""")

# ---- 3) alignC2 / alignC2Chord / resetC2 同时写相对量
rep("  if (p) { st.c2Abs = p; st.c2 = { k: k, ang: ang }; }",
    "  if (p) { st.c2Abs = p; st.c2 = { k: k, ang: ang }; st.c2Rel = { k: k, ang: ang }; }")
rep("  if (p) { st.c2Abs = p; st.c2 = { k: k, ang: 0 }; }",
    "  if (p) { st.c2Abs = p; st.c2 = { k: k, ang: 0 }; st.c2Rel = { k: k, ang: 0 }; }")
rep("  if (p) { st.c2Abs = p; st.c2 = { k: 1 / 3, ang: ang }; }",
    "  if (p) { st.c2Abs = p; st.c2 = { k: 1 / 3, ang: ang }; st.c2Rel = { k: 1 / 3, ang: ang }; }")

# ---- 4) 切换钉的性质：把手柄的表示换过去
rep("""function setPinKind(k) {
  if (k === st.pinKind) return;
  if (k === 'abs') {
    syncPin();                       // 把当前投影冻成坐标
    st.pinKind = 'abs';
  } else {""",
"""function setPinKind(k) {
  if (k === st.pinKind) return;
  if (k === 'abs') {
    syncPin();                       // 把当前投影冻成坐标
    var tgA = TMP.sol && TMP.sol.pin;
    if (tgA && tgA.mode === 'tag' && tgA.C2) st.c2Abs = { x: tgA.C2.x, y: tgA.C2.y };
    st.pinKind = 'abs';
  } else {
    var tgR = TMP.sol && TMP.sol.pin;
    if (tgR && tgR.mode === 'tag' && tgR.d > 1e-9 && st.c2Abs) {
      var rx = st.c2Abs.x - tgR.P.x, ry = st.c2Abs.y - tgR.P.y;
      var rl = Math.hypot(rx, ry);
      st.c2Rel = { k: rl / tgR.d, ang: rl < 1e-9 ? 0 : c2AngleTo(tgR.P, tgR.E, rx / rl, ry / rl) };
    }""")

# ---- 5) pinRatio：不再每帧反算，直接用记着的相对量
rep("""  if (st.pinMode === 'tag') {
    if (!st.pin) return null;
    c2Run();
    return { mode: 'tag', x: st.pin.x, y: st.pin.y, cutFrac: st.cutFrac || 0.2,
             c2: st.c2 };
  }""",
"""  if (st.pinMode === 'tag') {
    if (!st.pin) return null;
    st.c2 = { k: st.c2Rel.k, ang: st.c2Rel.ang };
    return { mode: 'tag', x: st.pin.x, y: st.pin.y, cutFrac: st.cutFrac || 0.2,
             c2: st.c2 };
  }""")

# ---- 6) 拖手柄：同时写两套
rep("""    st.c2 = { k: g.d > 1e-9 ? len / g.d : 1 / 3,
              ang: len < 1e-9 ? 0 : c2AngleTo(g.p, g.e, vx / len, vy / len) };""",
"""    st.c2 = { k: g.d > 1e-9 ? len / g.d : 1 / 3,
              ang: len < 1e-9 ? 0 : c2AngleTo(g.p, g.e, vx / len, vy / len) };
    st.c2Rel = { k: st.c2.k, ang: st.c2.ang };""")

# ---- 7) draw$：求解后归一
rep("""  var sol;
  try { sol = S.solve(o); } catch (e) { console.error(e); return; }
  var arms = S.buildArms(sol, o);""",
"""  var sol;
  try { sol = S.solve(o); sol = c2AfterSolve(o, sol); } catch (e) { console.error(e); return; }
  var arms = S.buildArms(sol, o);""")

# ---- 8) 预设载入：相对量进 c2Rel
rep("    st.c2Abs = null; st.c2Restore = { k: st.c2.k, ang: st.c2.ang };",
    "    st.c2Abs = null; st.c2Restore = { k: st.c2.k, ang: st.c2.ang };\n    st.c2Rel = { k: st.c2.k, ang: st.c2.ang };")

# ---- 9) 版本
rep("var VER = '0.1.23';", "var VER = '0.1.24';")

if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))

h = H.read_text(encoding="utf-8")
n = h.count("?v=0.1.23")
if n != 3:
    print("FAIL html hits=%d" % n); sys.exit(1)
H.write_text(h.replace("?v=0.1.23", "?v=0.1.24"), encoding="utf-8")
print("ok 0.1.24")
