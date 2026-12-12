"""0.5.6：非调节态长按钉 = 进调节态 + 加钉。

用户裁定（"1，非调节态长按直接进入调节态并且加钉"）：
- 钉的命中排在平移/缩放之前，否则按在钉上会先被「曲线带」抢走；
- 长按触发后要做完四件事：进调节态、拆钉、清干净 drag/dragGrip/pick、重绘；
- 抖动阈值 3 → 6 屏幕像素；命中半径 12px（和吸附一致），且补上此前漏乘的 zoom。

每个替换都断言命中恰好 1 次；任何一处不命中就整份不写盘。
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAIN = ROOT / "js" / "main.js"
HTML = ROOT / "index.html"

SUBS = [
    # ---- 1. 非调节态：钉的命中排在平移/缩放之前 ----
    (
        "  var has = !!(st.center && st.rEnd);\n  if (has) {\n    var ohs = outerPts();\n",
        "  var has = !!(st.center && st.rEnd);\n  if (has) {\n"
        "    // 0.5.6：非调节态长按钉 = 进调节态 + 加钉。命中必须排在平移/缩放之前，\n"
        "    // 否则按在钉上会先被「曲线带」抢走，变成整条平移。\n"
        "    if (st.pinMode === 'tag' && st.pin) {\n"
        "      var pn0 = st.multi ? pinDocPt(st.pinIdx) : pinDocPt(0);\n"
        "      if (pn0 && Math.hypot(d.x - pn0.x, d.y - pn0.y) * view.scale * view.zoom <= 12) {\n"
        "        drag = null; dragGrip = null; st.pick = null;\n"
        "        holdPress = { k: st.pinIdx, x: d.x, y: d.y, add: true };\n"
        "        startHold();\n"
        "        $('cv').style.cursor = 'pointer';\n"
        "        return;\n"
        "      }\n"
        "    }\n"
        "    var ohs = outerPts();\n",
    ),
    # ---- 2. 长按触发：先进调节态，再拆钉，最后清干净 ----
    (
        "    var k = holdPress.k;\n    holdPress = null;\n    dragGrip = null; st.grip = null;\n    togglePinLink(k);\n",
        "    var k = holdPress.k, add = !!holdPress.add;\n    holdPress = null;\n"
        "    dragGrip = null; st.grip = null;\n"
        "    // 非调节态长按：先进调节态，再拆钉，一步完成\n"
        "    if (add && !st.adjust) enterAdjust();\n"
        "    togglePinLink(k);\n"
        "    // 鼠标此刻还按着：清干净，免得松手前的移动落进调节态的抓手分支\n"
        "    drag = null; dragGrip = null; st.pick = null; st.grip = null;\n"
        "    draw();\n",
    ),
    # ---- 3. 抖动阈值 3 → 6 ----
    (
        "      if (Math.hypot(d.x - holdPress.x, d.y - holdPress.y) * view.scale * view.zoom > 3) clearHold();\n",
        "      if (Math.hypot(d.x - holdPress.x, d.y - holdPress.y) * view.scale * view.zoom > 6) clearHold();\n",
    ),
    # ---- 4. 没有 drag 时也要能取消长按（否则按住钉拖走，300ms 后照样触发） ----
    (
        "  if (!drag) return;\n\n  if (!drag.moved && Math.hypot(d.x - drag.x, d.y - drag.y) * view.scale > 3) drag.moved = true;\n",
        "  if (!drag) {\n"
        "    // 非调节态按在钉上时没有 drag：移动超过阈值就得把长按取消，否则拖走以后照样会触发\n"
        "    if (holdPress && Math.hypot(d.x - holdPress.x, d.y - holdPress.y) * view.scale * view.zoom > 6) clearHold();\n"
        "    return;\n"
        "  }\n\n"
        "  if (!drag.moved && Math.hypot(d.x - drag.x, d.y - drag.y) * view.scale > 3) drag.moved = true;\n",
    ),
    # ---- 5. 调节态抓手的命中半径补 zoom ----
    (
        "  var tol = 9 / (view.scale || 1);\n",
        "  var tol = 9 / ((view.scale || 1) * (view.zoom || 1));   // 以前漏乘 zoom，面板缩放越小越难按中\n",
    ),
    # ---- 6. 版本 ----
    (
        "var VER = '0.5.5';\n",
        "var VER = '0.5.6';\n",
    ),
]

HTML_SUBS = [("?v=0.5.5", "?v=0.5.6", 3)]


def read(p: Path) -> str:
    return p.read_text(encoding="utf-8").replace("\r\n", "\n")


def write(p: Path, s: str) -> None:
    p.write_bytes(s.replace("\n", "\r\n").encode("utf-8"))


def main() -> int:
    dry = "--dry" in sys.argv
    src = read(MAIN)
    html = read(HTML)
    bad = []
    for i, (old, new) in enumerate(SUBS, 1):
        c = src.count(old)
        if c != 1:
            bad.append("main.js #%d 命中 %d 次：%r" % (i, c, old[:50]))
            continue
        src = src.replace(old, new)
    for old, new, want in HTML_SUBS:
        c = html.count(old)
        if c != want:
            bad.append("index.html %r 命中 %d 次（期望 %d）" % (old, c, want))
            continue
        html = html.replace(old, new)
    if bad:
        print("未写盘：")
        for b in bad:
            print("  -", b)
        return 1
    if dry:
        print("dry ok：%d + %d" % (len(SUBS), len(HTML_SUBS)))
        return 0
    write(MAIN, src)
    write(HTML, html)
    print("已写盘：main.js %d 处，index.html %d 处" % (len(SUBS), len(HTML_SUBS)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
