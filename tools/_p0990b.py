# -*- coding: utf-8 -*-
"""0.99.0：版本号（三处 ?v= + VER + manifest）与两条隐藏性断言。"""
import pathlib
import re
import sys

root = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
V = "0.99.0"

idx = root / "index.html"
s = idx.read_text(encoding="utf-8")
n = len(re.findall(r"\?v=[0-9.]+", s))
s = re.sub(r"\?v=[0-9.]+", "?v=" + V, s)
idx.write_text(s, encoding="utf-8")

mf = root / "CSXS" / "manifest.xml"
t = mf.read_text(encoding="utf-8")
c1 = t.count('Version="0.1.0"')
t = t.replace('Version="0.1.0"', 'Version="' + V + '"')
mf.write_text(t, encoding="utf-8")

tst = root / "test" / "reltest.js"
js = tst.read_text(encoding="utf-8")
anchor = """  /* ---------------- 输出 ---------------- */"""
block = """  // 22/23 发布版隐藏调试痕迹（用户 2026-12-13「全默认」）
  (function () {
    var achk = document.getElementById('applyChk');
    var disp = achk ? getComputedStyle(achk).display : '?';
    var isBad = achk ? (String(achk.className).indexOf('bad') >= 0) : false;
    var okDefault = (b.devLevel() === 0) && (isBad ? disp === 'block' : disp === 'none');
    ok('22 默认不显示调试痕迹：调试图层=0，状态行不可见', okDefault,
      'devl=' + b.devLevel() + ' display=' + disp + ' bad=' + isBad);

    var d0 = b.devLevel();
    b.devCycle();
    var d1 = b.devLevel();
    var shown = achk ? getComputedStyle(achk).display : '?';
    b.devCycle(); b.devCycle();      // 1 → 2 → 0，回到原状态
    b.draw();
    ok('23 热键仍能唤起调试层（0→1→2→0 三态，唤起时状态行可见）',
      d1 !== d0 && shown === 'block' && b.devLevel() === d0,
      'd0=' + d0 + ' d1=' + d1 + ' shown=' + shown + ' back=' + b.devLevel());
  })();

""" + anchor
if js.count(anchor) != 1:
    sys.exit("anchor=%d" % js.count(anchor))
tst.write_text(js.replace(anchor, block), encoding="utf-8")
print("bumped to %s · index ?v= x%d · manifest x%d · assertions 22/23 added" % (V, n, c1))
