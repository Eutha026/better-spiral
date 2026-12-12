# -*- coding: utf-8 -*-
"""给断言页补一条 Esc 清空的测试。"""
import pathlib, sys

P = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\_out\reltest.js")
t = P.read_text(encoding="utf-8")
old = """  out.textContent = head + L.join('\\n')"""
new = """  st.center = { x: 120, y: 120 }; st.rEnd = 100; st.thetaV = 0; st.pin = null; st.pinRel = null;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok('Esc = 清空重来', st.center === null && st.rEnd === null);

  out.textContent = head + L.join('\\n')"""
if t.count(old) != 1:
    print("FAIL hits=%d" % t.count(old)); sys.exit(1)
P.write_text(t.replace(old, new, 1), encoding="utf-8")
print("ok  +Esc 测试")
