# -*- coding: utf-8 -*-
"""0.5.11：修「自动选点之后拖不动脱钉点」。

机制（0.5.10 起）：
  onDown 的调节态分支**先**跑 hitAnyPin(d)，命中别的臂就 switchPinIdx()。
  switchPinIdx 会 loadActivePin()，把抓手整组换成那条臂的。
  自动选点把 E 挪到螺线末端之后，E 常常正好落在某条臂的钉/切点 10px 以内：
  于是「点 E」被判定成「点了另一条臂的钉」→ 切臂 → 之后再用 E 的原坐标去
  hitTagGrip 当然对不上 → 返回 null → 直接 return，表现就是「脱钉点拖不动」。

修法：先试本臂抓手，抓不到才考虑切臂；切完再试一次。
"""
import io, sys

def rd(p):
    s = io.open(p, encoding='utf-8').read().replace('\r\n', '\n')
    return s

def wr(p, s):
    io.open(p, 'w', encoding='utf-8', newline='\r\n').write(s)

M = 'js/main.js'
s = rd(M)
hits = []

old = """    // 先看点到的是哪条臂的钉：不是当前臂就切过去，再重解一次抓手
    var kPin = st.pinMode === 'tag' ? hitAnyPin(d) : -1;
    if (kPin >= 0 && kPin !== st.pinIdx) switchPinIdx(kPin);
    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;
    if (!g) { drag = null; dragGrip = null; trace('调节态：没点中抓手 → 无操作'); return; }"""
new = """    // 0.5.11：**先试本臂的抓手**，抓不到才考虑「点的是别的臂的钉」。
    // 反过来的顺序（先 hitAnyPin）会误伤：自动选点把 E 挪到螺线末端后，E 常常
    // 落在某条臂的钉/切点 10px 以内，于是点 E 被当成「点了另一条臂」→ 切臂 →
    // 再用原坐标找抓手必然对不上 → 返回 null → 表现成「脱钉点拖不动」。
    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;
    if (!g) {
      var kPin = st.pinMode === 'tag' ? hitAnyPin(d) : -1;
      if (kPin >= 0 && kPin !== st.pinIdx) { switchPinIdx(kPin); g = st.pinMode === 'tag' ? hitTagGrip(d) : null; }
    }
    if (!g) { drag = null; dragGrip = null; trace('调节态：没点中抓手 → 无操作'); return; }"""
assert s.count(old) == 1, 'onDown adjust branch'
s = s.replace(old, new); hits.append('onDown-order')

old = "var VER = '0.5.10';"
new = "var VER = '0.5.11';"
assert s.count(old) == 1
s = s.replace(old, new); hits.append('VER')
wr(M, s)

H = 'index.html'
h = rd(H)
n = h.count('?v=0.5.10')
assert n == 3, 'index ?v count=%d' % n
h = h.replace('?v=0.5.10', '?v=0.5.11')
wr(H, h); hits.append('index?v=0.5.11 x3')

print('patched:', ', '.join(hits))
