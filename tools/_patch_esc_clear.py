# -*- coding: utf-8 -*-
"""Esc：调节态退出调节；不在调节态且已有螺线时清空，好重新点圆心（单击空白已改为忽略）。"""
import sys, pathlib

JS = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = JS.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")

old = """document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape' && st.adjust) {
    st.adjust = false; st.pick = null; st.grip = null; dragGrip = null;
    $('cv').style.cursor = 'default';
    syncUI(); draw();
  }
});"""
new = """document.addEventListener('keydown', function (ev) {
  if (ev.key !== 'Escape') return;
  if (st.adjust) {
    st.adjust = false; st.pick = null; st.grip = null; dragGrip = null;
    $('cv').style.cursor = 'default';
    syncUI(); draw();
    return;
  }
  // 不在调节态时：Esc 清空当前这根，好重新点一个圆心（单击空白现在只忽略，不再重开）
  if (!drag && !dragGrip && st.center) {
    st.center = null; st.rEnd = null; st.thetaV = null;
    st.pin = null; st.pinRel = null; st.pendingPin = null;
    syncUI(); draw();
    toast('已清空，点一下画布重新定圆心');
  }
});"""
n = t.count(old)
if n != 1:
    print("FAIL hits=%d" % n); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
JS.write_bytes(t.encode("utf-8"))
print("ok  Esc 清空")
