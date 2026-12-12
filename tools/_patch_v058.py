# -*- coding: utf-8 -*-
# 0.5.8：手柄 = 钉位置 + 固定偏移（臂 0 坐标系），相对/绝对两种钉同一套。
# 旧：相对钉把手柄存成「相对 P→E 弦的 k/ang」→ 切点一移，弦一转，手柄就跟着甩。
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIN = os.path.join(ROOT, "js", "main.js")
CORE = os.path.join(ROOT, "src", "spiral-core.js")
HTML = os.path.join(ROOT, "index.html")


def load(p):
    with io.open(p, "r", encoding="utf-8", newline="") as f:
        return f.read().replace("\r\n", "\n")


def save(p, s):
    with io.open(p, "w", encoding="utf-8", newline="") as f:
        f.write(s.replace("\n", "\r\n"))


def sub(s, name, old, new, count=1):
    n = s.count(old)
    if n != count:
        print("MISS [%s] found=%d expect=%d" % (name, n, count))
        print("--- old ---")
        print(old[:400])
        sys.exit(1)
    print("ok   [%s]" % name)
    return s.replace(old, new)


M = load(MAIN)

# ---------------------------------------------------------------- 1. 状态字段
M = sub(M, "state.c2Off",
        "  c2Rel: { k: 1 / 3, ang: 0 },   // 相对钉的真值：手柄相对 P→E 弦的比例与夹角\n",
        "  c2Rel: { k: 1 / 3, ang: 0 },   // 派生量：由 c2Off 换算出来，给核与预设用\n"
        "  c2Off: null,                   // 0.5.8 真值：手柄 = 钉 + 这个偏移（臂 0 坐标系）\n")

# ---------------------------------------------------------------- 2. 助手函数
M = sub(M, "helpers",
        "/** 由 (k, ang) 反算手柄的文档坐标 */",
        "/** 0.5.8：手柄的唯一真值是「相对钉位置的固定偏移」，两种钉同一套。\n"
        "    脱钉点怎么拖、C1 怎么变，手柄都不跟着甩；只有钉自己动，它才动。 */\n"
        "function setC2(p) {\n"
        "  if (!p) { st.c2Abs = null; st.c2Off = null; return; }\n"
        "  st.c2Abs = { x: p.x, y: p.y };\n"
        "  st.c2Off = st.pin ? { dx: p.x - st.pin.x, dy: p.y - st.pin.y } : null;\n"
        "}\n"
        "function c2OffAbs() {\n"
        "  if (!st.c2Off || !st.pin) return null;\n"
        "  return { x: st.pin.x + st.c2Off.dx, y: st.pin.y + st.c2Off.dy };\n"
        "}\n"
        "/** 由 (k, ang) 反算手柄的文档坐标 */")

# ---------------------------------------------------------------- 3. c2AfterSolve
M = sub(M, "afterSolve.restore",
        "    if (st.pinKind === 'abs') st.c2Abs = c2PointAt(tg.P, tg.E, st.c2Rel.k, st.c2Rel.ang);\n"
        "    st.c2Restore = null;\n"
        "  }\n"
        "  if (st.pinKind === 'abs' && st.c2Abs) {",
        "    setC2(c2PointAt(tg.P, tg.E, st.c2Rel.k, st.c2Restore.ang));\n"
        "    st.c2Restore = null;\n"
        "  }\n"
        "  // 0.5.8：两种钉同一套 —— 先用偏移算出绝对坐标，再反算 (k, ang) 喂给核\n"
        "  var abOff = c2OffAbs();\n"
        "  if (abOff) st.c2Abs = abOff;\n"
        "  if (st.c2Abs) {")

M = sub(M, "afterSolve.relBranch",
        "    if (sol.pin.C2) st.c2Abs = { x: sol.pin.C2.x, y: sol.pin.C2.y };",
        "    if (sol.pin.C2) setC2(sol.pin.C2);       // 第一次落位：把解出来的位置冻成偏移")

# ---------------------------------------------------------------- 4. 三个对齐函数
M = sub(M, "alignC2",
        "  if (p) { st.c2Abs = p; st.c2 = { k: k, ang: ang }; st.c2Rel = { k: k, ang: ang }; }",
        "  if (p) { setC2(p); st.c2 = { k: k, ang: ang }; st.c2Rel = { k: k, ang: ang }; }")
M = sub(M, "alignC2Chord",
        "  if (p) { st.c2Abs = p; st.c2 = { k: k, ang: 0 }; st.c2Rel = { k: k, ang: 0 }; }",
        "  if (p) { setC2(p); st.c2 = { k: k, ang: 0 }; st.c2Rel = { k: k, ang: 0 }; }")
M = sub(M, "resetC2",
        "  if (p) { st.c2Abs = p; st.c2 = { k: 1 / 3, ang: ang }; st.c2Rel = { k: 1 / 3, ang: ang }; }",
        "  if (p) { setC2(p); st.c2 = { k: 1 / 3, ang: ang }; st.c2Rel = { k: 1 / 3, ang: ang }; }")

# ---------------------------------------------------------------- 5. setPinKind
M = sub(M, "setPinKind",
        "    if (tgA && tgA.mode === 'tag' && tgA.C2) st.c2Abs = { x: tgA.C2.x, y: tgA.C2.y };",
        "    if (tgA && tgA.mode === 'tag' && tgA.C2) setC2(tgA.C2);")

# ---------------------------------------------------------------- 6. 拖手柄
M = sub(M, "applyGrip.c2",
        "    st.c2Abs = { x: d.x, y: d.y };\n    var len = Math.hypot(vx, vy);",
        "    setC2({ x: d.x, y: d.y });\n    var len = Math.hypot(vx, vy);")

# ---------------------------------------------------------------- 7. 单钉输入
M = sub(M, "pinRatio",
        "  return { mode: 'tag', x: st.pin.x, y: st.pin.y, cutFrac: st.cutFrac || 0.2,\n"
        "           c2: st.c2 };",
        "  return { mode: 'tag', x: st.pin.x, y: st.pin.y, cutFrac: st.cutFrac || 0.2,\n"
        "           c2: st.c2, c2Abs: c2OffAbs() || st.c2Abs };")

# ---------------------------------------------------------------- 8. 多钉输入
M = sub(M, "pinsForSolve",
        "    var c2 = p.c2Rel ? { k: p.c2Rel.k, ang: p.c2Rel.ang } : { k: 1 / 3, ang: 0 };\n"
        "    out.push({ mode: 'tag', x: base.x, y: base.y,\n"
        "               cutFrac: p.cutFrac == null ? 0.2 : p.cutFrac, c2: c2 });",
        "    var c2 = p.c2Rel ? { k: p.c2Rel.k, ang: p.c2Rel.ang } : { k: 1 / 3, ang: 0 };\n"
        "    var c2A = p.c2Off ? { x: base.x + p.c2Off.dx, y: base.y + p.c2Off.dy } : null;\n"
        "    out.push({ mode: 'tag', x: base.x, y: base.y,\n"
        "               cutFrac: p.cutFrac == null ? 0.2 : p.cutFrac, c2: c2, c2Abs: c2A });")

# ---------------------------------------------------------------- 9. 钉记录
M = sub(M, "blankPin",
        "           c2Rel: { k: 1 / 3, ang: 0 }, c2Abs: null };",
        "           c2Rel: { k: 1 / 3, ang: 0 }, c2Abs: null, c2Off: null };")
M = sub(M, "clonePin",
        "           c2Abs: p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null,\n"
        "           linked: !!p.linked };",
        "           c2Abs: p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null,\n"
        "           c2Off: p.c2Off ? { dx: p.c2Off.dx, dy: p.c2Off.dy } : null,\n"
        "           linked: !!p.linked };")
M = sub(M, "ensurePins",
        "    if (st.c2Abs) p0.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };",
        "    if (st.c2Abs) p0.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };\n"
        "    if (st.c2Off) p0.c2Off = { dx: st.c2Off.dx, dy: st.c2Off.dy };")
M = sub(M, "loadActivePin",
        "  st.c2Abs = p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null;",
        "  st.c2Abs = p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null;\n"
        "  st.c2Off = p.c2Off ? { dx: p.c2Off.dx, dy: p.c2Off.dy } : null;")
M = sub(M, "saveActivePin",
        "  if (st.c2Abs) p.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };\n"
        "  if (st.pinKind === 'abs' && st.pin) p.pinAbs = { x: st.pin.x, y: st.pin.y };",
        "  if (st.c2Abs) p.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };\n"
        "  if (st.c2Off) p.c2Off = { dx: st.c2Off.dx, dy: st.c2Off.dy };\n"
        "  if (st.pinKind === 'abs' && st.pin) p.pinAbs = { x: st.pin.x, y: st.pin.y };")
M = sub(M, "syncPin",
        "  if (st.cutFrac != null) p.cutFrac = st.cutFrac;\n"
        "  if (st.pinKind === 'rel') {",
        "  if (st.cutFrac != null) p.cutFrac = st.cutFrac;\n"
        "  if (st.c2Off) p.c2Off = { dx: st.c2Off.dx, dy: st.c2Off.dy };\n"
        "  if (st.pinKind === 'rel') {")

# ---------------------------------------------------------------- 10. 自动选点 / 演示
M = sub(M, "autoCut.reset",
        "  st.c2Abs = null;\n"
        "  if (st.pins && st.pins[st.pinIdx]) delete st.pins[st.pinIdx].c2Abs;",
        "  st.c2Abs = null;\n"
        "  st.c2Off = null;\n"
        "  if (st.pins && st.pins[st.pinIdx]) { delete st.pins[st.pinIdx].c2Abs; delete st.pins[st.pinIdx].c2Off; }")
M = sub(M, "seedDemo.c2",
        "  st.c2Rel = { k: 1 / 3, ang: 0 };",
        "  st.c2Rel = { k: 1 / 3, ang: 0 };\n  st.c2Off = null;")

# ---------------------------------------------------------------- 11. 预设
M = sub(M, "curParams.pins",
        "                 c2: { k: num(q.c2Rel ? q.c2Rel.k : 1 / 3, 4),\n"
        "                       angDeg: num((q.c2Rel ? q.c2Rel.ang : 0) * R2D, 2) },",
        "                 c2: { k: num(q.c2Rel ? q.c2Rel.k : 1 / 3, 4),\n"
        "                       angDeg: num((q.c2Rel ? q.c2Rel.ang : 0) * R2D, 2) },\n"
        "                 c2Off: q.c2Off ? { dx: num(q.c2Off.dx, 4), dy: num(q.c2Off.dy, 4) } : null,")
M = sub(M, "loadPreset.pins",
        "        r.c2Rel = q.c2 ? { k: q.c2.k, ang: (q.c2.angDeg || 0) * D2R } : { k: 1 / 3, ang: 0 };\n"
        "        return r;",
        "        r.c2Rel = q.c2 ? { k: q.c2.k, ang: (q.c2.angDeg || 0) * D2R } : { k: 1 / 3, ang: 0 };\n"
        "        r.c2Off = q.c2Off ? { dx: q.c2Off.dx, dy: q.c2Off.dy } : null;\n"
        "        return r;")

# 旧预设一次性作废（用户 2026-12-11：v1.0.0 以前的预设全是垃圾）
M = sub(M, "purge.key1", "    if (localStorage.getItem('bs.purge.v1')) return;",
        "    if (localStorage.getItem('bs.purge.v2')) return;")
M = sub(M, "purge.key2", "    localStorage.setItem('bs.purge.v1', ",
        "    localStorage.setItem('bs.purge.v2', ")

# ---------------------------------------------------------------- 12. 版本
M = sub(M, "VER", "var VER = '0.5.7';", "var VER = '0.5.8';")
save(MAIN, M)

C = load(CORE)
C = sub(C, "solveTag.c2Abs",
        "    var c2 = pinIn.c2 || {};\n"
        "    var k1 = 1 / 3;",
        "    var c2 = pinIn.c2 || {};\n"
        "    // 0.5.8：面板可以直传手柄的绝对坐标（臂 0 帧），这里换算成核自己的 (k, ang)。\n"
        "    // 基准与下面 C2 = P + rot(b2, a2) * d * k2 完全一致，所以换算不改变几何。\n"
        "    if (pinIn.c2Abs) {\n"
        "      var ax0 = pinIn.c2Abs.x - P.x, ay0 = pinIn.c2Abs.y - P.y;\n"
        "      var al0 = Math.hypot(ax0, ay0);\n"
        "      var bx0 = -dx / d, by0 = -dy / d;\n"
        "      c2 = { k: al0 / d, ang: Math.atan2(bx0 * ay0 - by0 * ax0, bx0 * ax0 + by0 * ay0) };\n"
        "    }\n"
        "    var k1 = 1 / 3;")
save(CORE, C)

H = load(HTML)
n = H.count("?v=0.5.7")
if n != 3:
    print("MISS [html.v] found=%d expect=3" % n)
    sys.exit(1)
H = H.replace("?v=0.5.7", "?v=0.5.8")
save(HTML, H)
print("ok   [html.v] x3")
print("ALL PATCHED")
