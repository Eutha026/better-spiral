# -*- coding: utf-8 -*-
"""给 __bs 一个 tmpArms()（仅供离线测试取真实曲线点），并让测试用它取点。"""
import sys, pathlib

M = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8")
if crlf: t = t.replace("\r\n", "\n")

old = "  outerPt: outerPt, distToArms: distToArms, enterAdjust: enterAdjust, exitAdjust: exitAdjust };"
new = "  outerPt: outerPt, distToArms: distToArms, enterAdjust: enterAdjust, exitAdjust: exitAdjust,\n  tmpArms: function () { return TMP.arms; }, tmpSol: function () { return TMP.sol; } };"
if t.count(old) != 1:
    print("FAIL main hits=%d" % t.count(old)); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))

R = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\reltest.js")
s = R.read_text(encoding="utf-8")
old2 = """    // 阿基米德：r = rEnd·(θ/θ_end)，θ 从圆心向外到 thetaV。取 70% 处那一点。
    var mid = (function () {
      var f = 0.7, off = 2 * Math.PI * st.turns * (1 - f);
      var a = st.thetaV - off;
      return { x: st.center.x + f * st.rEnd * Math.cos(a), y: st.center.y + f * st.rEnd * Math.sin(a) };
    })();"""
new2 = """    // 直接取真实曲线上第 2 个臂的中间锚点，避免自己推公式推反了方向
    bs.draw();
    var mid = (function () {
      var arms = bs.tmpArms() || [];
      var arm = arms[0] || [];
      var q = arm[Math.max(1, Math.floor(arm.length / 2))];
      return q ? { x: q.x, y: q.y } : { x: C0.x, y: C0.y };
    })();"""
if s.count(old2) != 1:
    print("FAIL test hits=%d" % s.count(old2)); sys.exit(1)
R.write_text(s.replace(old2, new2, 1), encoding="utf-8")
print("ok tmpArms + test")
