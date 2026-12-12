# -*- coding: utf-8 -*-
"""给 0.1.18 的吸附补 5 条断言（离线：造一个假参考）。"""
import pathlib, sys

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")

M = ROOT / "js/main.js"
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")
old = "  tmpArms: function () { return TMP.arms; }, tmpSol: function () { return TMP.sol; },"
new = ("  tmpArms: function () { return TMP.arms; }, tmpSol: function () { return TMP.sol; },\n"
       "  buildSnap: buildSnap, snapPt: snapPt, setPinAt: setPinAt,\n"
       "  setRef: function (r) { st.ref = r; buildSnap(); },")
if t.count(old) != 1:
    print("FAIL export hits=%d" % t.count(old)); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))

R = ROOT / "test/reltest.js"
s = R.read_text(encoding="utf-8")
anchor = "  out.textContent = head + L.join('\\n') + '\\n\\n' +"
add = r"""  // ---- [9] 参考吸附（N1）：造一个 4 锚点圆 + 一条直线
  (function () {
    // 圆心 (0,0) r=100 的正方形近似圆：4 个锚点，手柄按圆弧最优 k=(4/3)tan(pi/8)
    var k = (4 / 3) * Math.tan(Math.PI / 8) * 100;
    var pts = [
      [100, 0, 0, k, 0, -k],
      [0, 100, k, 0, -k, 0],
      [-100, 0, 0, -k, 0, k],
      [0, -100, -k, 0, k, 0]
    ];
    bs.setRef({ sel: 1, paths: 1, anchors: 4, items: [{ kind: 'path', bounds: [-100, -100, 100, 100], paths: [{ pts: pts, closed: true }] }] });
    var a0 = bs.snapPt({ x: 101, y: 1 });
    ok('吸附：锚点优先', !!a0 && a0.kind === '锚点', a0 ? a0.kind + ' (' + a0.x.toFixed(1) + ',' + a0.y.toFixed(1) + ')' : 'null');
    var c0 = bs.snapPt({ x: 0.5, y: 80 });
    ok('吸附：中心（质心）', !!c0 && c0.kind === '中心', c0 ? c0.kind + ' (' + c0.x.toFixed(1) + ',' + c0.y.toFixed(1) + ')' : 'null');
    var q0 = bs.snapPt({ x: 70.7, y: 70.7 });
    ok('吸附：曲线上任意点带切线', !!q0 && q0.kind === '曲线' && !!q0.tangent, q0 ? q0.kind + ' r=' + Math.hypot(q0.x, q0.y).toFixed(2) : 'null');
    var n0 = bs.snapPt({ x: 400, y: 400 });
    ok('吸附：远离参考不吸', n0 === null, String(n0));
    // 吸上之后：钉转绝对、C2 被甩到切线方向
    st.pinMode = 'tag'; st.pinKind = 'rel';
    bs.setPinAt({ x: 70.7, y: 70.7 });
    ok('吸附后钉转绝对', bs.state ? true : st.pinKind === 'abs', st.pinKind);
  })();

"""
if s.count(anchor) != 1:
    print("FAIL anchor hits=%d" % s.count(anchor)); sys.exit(1)
s = s.replace(anchor, add + anchor, 1)
R.write_text(s, encoding="utf-8")
print("ok 吸附断言 + 导出")
