# -*- coding: utf-8 -*-
import pathlib, re
root = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
p = root/"js"/"main.js"; s = p.read_text(encoding="utf-8")

old = "    var thNew = st.cutThetaPrev - dth;"
new = ("    // 0.99.2：符号随旋转方向翻转。0.10.12 实测的负号是在默认 ccw=true（逆）下量的；\n"
       "    // ccw=false（顺）时曲线参数方向相反，同一手动作业必须取正号，否则脱钉点反着跑。\n"
       "    var thNew = st.cutThetaPrev + (st.ccw ? -dth : dth);")
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new)
assert s.count("var VER = '0.99.1';") == 1
s = s.replace("var VER = '0.99.1';", "var VER = '0.99.2';")
p.write_text(s, encoding="utf-8")

idx = root/"index.html"; t = idx.read_text(encoding="utf-8")
assert t.count("?v=0.99.1") == 3
idx.write_text(t.replace("?v=0.99.1", "?v=0.99.2"), encoding="utf-8")
mf = root/"CSXS"/"manifest.xml"; u = mf.read_text(encoding="utf-8")
assert u.count("0.99.1") == 2
mf.write_text(u.replace("0.99.1", "0.99.2"), encoding="utf-8")

# 断言 18.4
rp = root/"test"/"reltest.js"; r = rp.read_text(encoding="utf-8")
anchor = "    st.grip = null; st.gripArm = null;"
i = r.find(anchor, r.find("18.3"))
assert i > 0, "anchor 18.3 not found"
block = (
"    /* 18.4 0.99.2：旋转方向翻转后，拖环仍跟手（两种方向下脱钉点朝同一屏幕方向走） */\n"
"    function dragSignE(ccw) {\n"
"      reset();\n"
"      st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.adjust = false;\n"
"      st.center = { x: 0, y: 0 }; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 1;\n"
"      st.ref = null; st.lastSnap = null; st.cutFrac = 0.4; st.pins = []; st.ccw = ccw;\n"
"      st.pins.push({ pin: { x: 260, y: 60 }, handle: null, kind: 'rel', linked: true, cutFrac: null });\n"
"      b.draw();\n"
"      var E = b.toDoc(b.sol().pin.E, 0);\n"
"      var a0 = Math.atan2(E.y - st.center.y, E.x - st.center.x);\n"
"      var rr = Math.hypot(E.x - st.center.x, E.y - st.center.y) || 100;\n"
"      st.grip = 'e'; st.gripArm = 0;\n"
"      for (var s2 = 1; s2 <= 6; s2++) {\n"
"        var ab = a0 + s2 * 0.08;\n"
"        b.applyGrip({ x: st.center.x + rr * Math.cos(ab), y: st.center.y + rr * Math.sin(ab) });\n"
"        b.draw();\n"
"      }\n"
"      var E1 = b.toDoc(b.sol().pin.E, 0);\n"
"      var a1 = Math.atan2(E1.y - st.center.y, E1.x - st.center.x);\n"
"      var dd = a1 - a0;\n"
"      while (dd > Math.PI) dd -= 2 * Math.PI;\n"
"      while (dd < -Math.PI) dd += 2 * Math.PI;\n"
"      st.grip = null; st.gripArm = null; st.ccw = true;\n"
"      return dd;\n"
"    }\n"
"    var dCCW = dragSignE(true), dCWs = dragSignE(false);\n"
"    ok('18.4 旋转方向翻转后拖环仍跟手', dCCW * dCWs > 0 && Math.abs(dCCW) > 0.05 && Math.abs(dCWs) > 0.05,\n"
"      'ccw=' + (dCCW * 180 / Math.PI).toFixed(2) + '\\u00b0 cw=' + (dCWs * 180 / Math.PI).toFixed(2) + '\\u00b0');\n"
)
r = r[:i] + block + r[i:]
rp.write_text(r, encoding="utf-8")
print("patched main+test")
