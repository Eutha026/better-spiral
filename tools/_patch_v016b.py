# -*- coding: utf-8 -*-
"""seedDemo 里 mid/end 已废：统一落到 tag；另加 ?pinkind=abs 演示绝对钉。"""
import sys, pathlib

P = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = P.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8")
if crlf: t = t.replace("\r\n", "\n")

old = """  if (q.pin === 'end') {
    st.pinMode = 'end';
    st.pin = { x: st.center.x + 250, y: st.center.y };
  } else if (q.pin === 'mid') {
    st.pinMode = 'mid';
    var a = st.thetaV + 0.9;
    st.pin = { x: st.center.x + 0.55 * st.rEnd * Math.cos(a), y: st.center.y + 0.55 * st.rEnd * Math.sin(a) };
  } else if (q.pin === 'tag') {
    // 脱轨：钉放在螺线外侧一点，能明显看出末端独立拐出去
    st.pinMode = 'tag';
    var a2 = st.thetaV + 1.15;
    st.pin = { x: st.center.x + 1.02 * st.rEnd * Math.cos(a2), y: st.center.y + 1.02 * st.rEnd * Math.sin(a2) };
  }
  if (st.pinMode !== 'none' && st.pin) st.pinRel = pinToRel(st.pin);"""
new = """  if (q.pin === 'tag' || q.pin === 'mid' || q.pin === 'end') {
    // mid/end 两个模式已撤；演示里一律落到「末端脱轨」
    st.pinMode = 'tag';
    var a2 = st.thetaV + 1.15;
    st.pin = { x: st.center.x + 1.02 * st.rEnd * Math.cos(a2), y: st.center.y + 1.02 * st.rEnd * Math.sin(a2) };
  }
  if (q.pinkind === 'abs') st.pinKind = 'abs';
  if (st.pinMode !== 'none' && st.pin) st.pinRel = st.pinKind === 'abs' ? null : pinToRel(st.pin);"""

if t.count(old) != 1:
    print("FAIL hits=%d" % t.count(old)); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
P.write_bytes(t.encode("utf-8"))
print("ok seedDemo")
