# -*- coding: utf-8 -*-
"""0.1.22：拖钉后不再被螺线切向覆盖；非调节态不画尾巴抓手。"""
import sys, pathlib

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
M = ROOT / "js" / "main.js"
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")

def rep(old, new):
    global t
    n = t.count(old)
    if n != 1:
        print("FAIL hits=%d :: %s" % (n, old.split("\n")[0][:70])); sys.exit(1)
    t = t.replace(old, new, 1)

# ① 拖钉不再重算方向（E 根本没动；重算会用螺线切向覆盖刚对齐的参考切向）
rep("""  if (st.c2Lock && (st.grip === 'e' || st.grip === 'p')) { recomputeC2Dir(); draw(); }""",
"""  // 只有切点真的动了才重算方向。拖钉（'p'）在几何上不动 E，
  // 以前在这里重算会用「螺线切向」覆盖 setPinAt 刚对齐的「参考切向」（2026-12-10 实测）。
  if (st.c2Lock && st.grip === 'e') { recomputeC2Dir(); draw(); }""")

# ② 非调节态不画尾巴抓手，只留钉
rep("""function paintTagGrips(ctx, o) {
  if (st.pinMode !== 'tag' || !TMP.sol || !TMP.sol.pin || TMP.sol.pin.mode !== 'tag') return;""",
"""function paintTagGrips(ctx, o) {
  if (st.pinMode !== 'tag' || !TMP.sol || !TMP.sol.pin || TMP.sol.pin.mode !== 'tag') return;
  // 非调节态不画抓手：绝对钉的 P 是钉死的，但尾巴每天重解，C2 会跟着本体跑，
  // 看上去像「钉子的手柄在乱动」（2026-12-10 实测）。钉本身由 paintPin 画。
  if (!st.adjust) return;""")

rep("var VER = '0.1.21';", "var VER = '0.1.22';")

if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))
print("ok js/main.js (3)")

H = ROOT / "index.html"
raw = H.read_bytes(); crlf2 = b"\r\n" in raw
h = raw.decode("utf-8").replace("\r\n", "\n")
if h.count("?v=0.1.21") != 3:
    print("FAIL ver"); sys.exit(1)
h = h.replace("?v=0.1.21", "?v=0.1.22")
if crlf2: h = h.replace("\n", "\r\n")
H.write_bytes(h.encode("utf-8"))
print("ok index.html x3")
