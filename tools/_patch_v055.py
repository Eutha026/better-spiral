"""0.5.5：多钉模式默认关闭。

用户要求：长按激活另一颗钉之前，整个界面（画布、面板、求解）看上去和不存在多钉模式一样。
做法是一个 st.multi 开关（默认 false），挡在四处无条件执行多钉逻辑的地方：
① makeOpt 的 pins 分支 ② paintPin 的 n 颗循环 ③ refreshPinList 的臂行 ④ 状态行的「第 x/n 条」。
单钉时求解走 makeOpt().pin（pinRatio），核里 buildArms 按臂旋转，等价于 0.1.28。

每个替换都断言命中恰好 1 次；任何一处不命中就整份不写盘。
"""
import io
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAIN = ROOT / "js" / "main.js"
HTML = ROOT / "index.html"

SUBS = [
    # ---- 状态位 ----
    (
        "  pins: [], pinIdx: 0,              // 0.5.1 多钉：每条臂一份；上面那几个字段是「当前臂」的视图\n",
        "  pins: [], pinIdx: 0,              // 0.5.1 多钉：每条臂一份；上面那几个字段是「当前臂」的视图\n"
        "  multi: false,                     // 0.5.5 多钉模式：长按第一颗钉之前一律 false，界面与求解都按单钉走\n",
    ),
    # ---- syncPin：单钉分支 ----
    (
        "function syncPin() {\n  if (st.pinMode === 'none') return;\n  ensurePins();\n",
        "function syncPin() {\n  if (st.pinMode === 'none') return;\n"
        "  // 单钉模式：一颗钉，三条臂由核按臂旋转（0.1.28 那条路），多钉的数据一格都不碰\n"
        "  if (!st.multi) {\n"
        "    if (st.pinKind === 'rel') {\n"
        "      var P0 = pinFromRel(st.pinRel);\n"
        "      if (P0) st.pin = P0;\n"
        "    }\n"
        "    return;\n"
        "  }\n"
        "  ensurePins();\n",
    ),
    # ---- makeOpt：pins 只在多钉时产生 ----
    (
        "  var pins = st.pinMode === 'tag' ? pinsForSolve() : null;\n",
        "  var pins = (st.multi && st.pinMode === 'tag') ? pinsForSolve() : null;\n",
    ),
    (
        "    pin: pins ? pins[idx] : null, pins: pins, pinIdx: idx\n",
        "    pin: pins ? pins[idx] : pinRatio(), pins: pins, pinIdx: idx\n",
    ),
    # ---- pinDocPt / pinHandlePt：单钉直接返回那颗钉 ----
    (
        "function pinDocPt(k) {\n  var n = Math.max(1, Math.round(st.arms || 1)), o = { thetaV: st.thetaV };\n",
        "function pinDocPt(k) {\n"
        "  if (!st.multi) return st.pin ? { x: st.pin.x, y: st.pin.y } : null;\n"
        "  var n = Math.max(1, Math.round(st.arms || 1)), o = { thetaV: st.thetaV };\n",
    ),
    (
        "function pinHandlePt(k) {\n  var n = Math.max(1, Math.round(st.arms || 1));\n",
        "function pinHandlePt(k) {\n"
        "  if (!st.multi) {\n"
        "    var s1 = TMP.sol && TMP.sol.pin;\n"
        "    if (!s1 || s1.mode !== 'tag') return null;\n"
        "    return st.pinKind === 'abs' ? { x: s1.E.x, y: s1.E.y } : { x: s1.P.x, y: s1.P.y };\n"
        "  }\n"
        "  var n = Math.max(1, Math.round(st.arms || 1));\n",
    ),
    # ---- 臂行：多钉才出现 ----
    (
        "  var show = st.pinMode === 'tag' && !!st.pin && n > 1;\n",
        "  var show = st.multi && st.pinMode === 'tag' && !!st.pin && n > 1;\n",
    ),
    # ---- 状态行：单钉不写「第 x/n 条」 ----
    (
        "    + ' \u00b7 \u7b2c ' + (st.pinIdx + 1) + '/' + Math.max(1, Math.round(st.arms || 1)) + ' \u6761'\n",
        "    + (st.multi ? (' \u00b7 \u7b2c ' + (st.pinIdx + 1) + '/' + Math.max(1, Math.round(st.arms || 1)) + ' \u6761') : '')\n",
    ),
    # ---- paintPin：单钉只画一颗 ----
    (
        "  var n = Math.max(1, Math.round(st.arms || 1));\n"
        "  for (var k = 0; k < n; k++) {\n"
        "    var pt = pinDocPt(k);\n"
        "    if (!pt) continue;\n"
        "    var q = d2s(pt.x, pt.y);\n"
        "    var act = (k === st.pinIdx);\n",
        "  var n = st.multi ? Math.max(1, Math.round(st.arms || 1)) : 1;\n"
        "  for (var k = 0; k < n; k++) {\n"
        "    var pt = pinDocPt(k);\n"
        "    if (!pt) continue;\n"
        "    var q = d2s(pt.x, pt.y);\n"
        "    var act = st.multi ? (k === st.pinIdx) : true;\n",
    ),
    # ---- setPinAt：反变换只在多钉且非 0 号臂 ----
    (
        "  if (nP > 1 && st.pinIdx > 0 && st.center) {\n",
        "  if (st.multi && nP > 1 && st.pinIdx > 0 && st.center) {\n",
    ),
    # ---- setPinKind：先写 pinAbs 再改性质 ----
    (
        "  if (k === 'abs') {\n    syncPin();                       // 把当前投影冻成坐标\n",
        "  if (k === 'abs') {\n    syncPin();                       // 把当前投影冻成坐标\n"
        "    // 顺序坑：syncPin 在 st.pinKind 还没切换时走的是相对分支，p.pinAbs 留着上一次的旧坐标，\n"
        "    // 于是求解继续用旧值，一按「绝对」钉就跳回旧位置。这里补一次显式写回。\n"
        "    if (st.multi && st.pin && st.pins && st.pins[st.pinIdx]) {\n"
        "      st.pins[st.pinIdx].pinAbs = { x: st.pin.x, y: st.pin.y };\n"
        "    }\n",
    ),
    # ---- 长按：第一次长按才进入多钉，且只拆被按的那一颗 ----
    (
        "function togglePinLink(k) {\n  ensurePins();\n  var n = Math.max(1, Math.round(st.arms || 1));\n",
        "function togglePinLink(k) {\n"
        "  var n = Math.max(1, Math.round(st.arms || 1));\n"
        "  // 第一次长按 = 进入多钉：就地克隆成 n 份（视觉不跳），只拆开被按的那一颗，其余仍在对称组\n"
        "  if (!st.multi) {\n"
        "    st.pinIdx = (k >= 0 && k < n) ? k : 0;\n"
        "    ensurePins();\n"
        "    st.pins[st.pinIdx] = clonePin(st.pins[0]);\n"
        "    st.pins[st.pinIdx].linked = false;\n"
        "    st.multi = true;\n"
        "    loadActivePin(); syncPin(); syncUI(); draw();\n"
        "    toast('\\u7b2c ' + (st.pinIdx + 1) + ' \\u9897\\u9489\\u5df2\\u72ec\\u7acb\\uff0c\\u4ece\\u73b0\\u5728\\u8d77\\u53ea\\u52a8\\u5b83\\u81ea\\u5df1', 3200);\n"
        "    return false;\n"
        "  }\n"
        "  ensurePins();\n",
    ),
    # ---- 版本 ----
    (
        "var VER = '0.5.4';\n",
        "var VER = '0.5.5';\n",
    ),
]

HTML_SUBS = [
    ("?v=0.5.4", "?v=0.5.5", 3),
]


def read(p: Path) -> str:
    return p.read_text(encoding="utf-8").replace("\r\n", "\n")


def write(p: Path, s: str) -> None:
    p.write_bytes(s.replace("\n", "\r\n").encode("utf-8"))


def main() -> int:
    dry = "--dry" in sys.argv
    main_src = read(MAIN)
    html_src = read(HTML)
    problems = []

    for i, (old, new) in enumerate(SUBS, 1):
        c = main_src.count(old)
        if c != 1:
            problems.append("main.js #%d 命中 %d 次：%r" % (i, c, old[:60]))
            continue
        main_src = main_src.replace(old, new)

    for old, new, want in HTML_SUBS:
        c = html_src.count(old)
        if c != want:
            problems.append("index.html %r 命中 %d 次（期望 %d）" % (old, c, want))
            continue
        html_src = html_src.replace(old, new)

    if problems:
        print("未写盘，有问题：")
        for p in problems:
            print("  -", p)
        return 1

    if dry:
        print("dry ok：%d 条 main.js + %d 条 index.html" % (len(SUBS), len(HTML_SUBS)))
        return 0

    write(MAIN, main_src)
    write(HTML, html_src)
    print("已写盘：main.js %d 处，index.html %d 处" % (len(SUBS), len(HTML_SUBS)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
