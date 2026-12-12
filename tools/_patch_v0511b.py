# -*- coding: utf-8 -*-
"""0.5.11 后半：解开「最后 10% 拖不动」的平台。

机制：核里 cutTheta 被钳在 0.9·thetaEnd（src/spiral-core.js:200），
而 cutFrac 下限是 0.02（:198）—— frac=0.02 对应 theta≈0.98·thetaEnd，
照样被钳到 0.9 → **frac 在 0~0.1 这一整段都映射到同一个点**。
0.5.10 的自动选点恰好把 E 停在这个钳位边界上（判据单调，永远选最小），
于是往外拖 E 时，光标给的 theta 被钳回 0.9θe → 画面上一点不动 = 「拖不动脱钉点」。

修法：钳位放到 0.999、frac 下限放到 0.005，让「最末 0.5%」成为一个真实可拖的点。
"""
import io

def rd(p):
    return io.open(p, encoding='utf-8').read().replace('\r\n', '\n')
def wr(p, s):
    io.open(p, 'w', encoding='utf-8', newline='\r\n').write(s)

C = 'src/spiral-core.js'
s = rd(C); hits = []

old = "var frac = clamp(pinIn.cutFrac == null ? 0.2 : pinIn.cutFrac, 0.02, 0.5);"
new = "var frac = clamp(pinIn.cutFrac == null ? 0.2 : pinIn.cutFrac, 0.005, 0.5);"
assert s.count(old) == 1, 'frac floor'
s = s.replace(old, new); hits.append('frac floor 0.005')

old = """    if (cutTheta > sol.thetaEnd * 0.9) { cutTheta = sol.thetaEnd * 0.9; }"""
new = """    // 0.5.11：以前钳在 0.9·thetaEnd，于是 frac<~0.1 全落在同一个点上（平台）——
    // 自动选点把 E 停在边界后，往外拖一点反应都没有。放到 0.999 让最末段可拖。
    if (cutTheta > sol.thetaEnd * 0.999) { cutTheta = sol.thetaEnd * 0.999; }"""
assert s.count(old) == 1, 'theta clamp'
s = s.replace(old, new); hits.append('theta clamp 0.999')

old = "    return clamp(rest / total, 0.02, 0.5);"
new = "    return clamp(rest / total, 0.005, 0.5);"
assert s.count(old) == 1, 'inverse floor'
s = s.replace(old, new); hits.append('inverse floor 0.005')
wr(C, s)

M = 'js/main.js'
s = rd(M)
old = "  var cfMin = 0.02, cfMax = 0.50, N = 48;"
new = "  var cfMin = 0.005, cfMax = 0.50, N = 48;"
assert s.count(old) == 1, 'cfMin'
s = s.replace(old, new); hits.append('cfMin 0.005')
wr(M, s)
print('patched:', ', '.join(hits))
