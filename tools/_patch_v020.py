# -*- coding: utf-8 -*-
"""0.1.20：对象级中心用 geometricBounds；中心候选去重；中心不依赖 closed。"""
import sys, pathlib, re

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")

def edit(path, pairs, count_expect=None):
    p = ROOT / path
    raw = p.read_bytes(); crlf = b"\r\n" in raw
    t = raw.decode("utf-8").replace("\r\n", "\n")
    for old, new in pairs:
        n = t.count(old)
        if n != 1:
            print("FAIL %s hits=%d :: %s" % (path, n, old.split("\n")[0][:60])); sys.exit(1)
        t = t.replace(old, new, 1)
    if crlf: t = t.replace("\n", "\r\n")
    p.write_bytes(t.encode("utf-8"))
    print("ok", path)

# 1) host.jsx：几何中心用 geometricBounds，取不到才退回 visibleBounds
edit("jsx/host.jsx", [(
"""      try { rec.bounds = it.visibleBounds; } catch (e3) {}""",
"""      // 中心必须只依赖几何：visibleBounds 含描边（0.5pt 描边会让中心偏 0.25pt）
      try { rec.bounds = it.geometricBounds; } catch (e3) {}
      if (!rec.bounds) { try { rec.bounds = it.visibleBounds; } catch (e3) {} }"""
)])

# 2) main.js：中心去重 + 暴露 snapPool + 版本
edit("js/main.js", [
(
"""  var segs = [], anchors = [], centers = [];
  function seg(a, b) {""",
"""  var segs = [], anchors = [], centers = [];
  function pushC(x, y) {
    for (var i = 0; i < centers.length; i++) {
      if (Math.hypot(centers[i].x - x, centers[i].y - y) < 0.5) return;
    }
    centers.push({ x: x, y: y });
  }
  function seg(a, b) {"""
),
(
"""    if (it.bounds) centers.push({ x: (it.bounds[0] + it.bounds[2]) / 2, y: (it.bounds[1] + it.bounds[3]) / 2 });""",
"""    if (it.bounds) pushC((it.bounds[0] + it.bounds[2]) / 2, (it.bounds[1] + it.bounds[3]) / 2);"""
),
(
"""        if (Math.abs(A) > 1e-9) centers.push({ x: cx / (3 * A), y: cy / (3 * A) });""",
"""        if (Math.abs(A) > 1e-9) pushC(cx / (3 * A), cy / (3 * A));"""
),
(
"""  buildSnap: buildSnap, snapPt: snapPt, setPinAt: setPinAt,""",
"""  buildSnap: buildSnap, snapPt: snapPt, snapPool: function () { return SNAP; }, setPinAt: setPinAt,"""
),
(
"""var VER = '0.1.19';""",
"""var VER = '0.1.20';"""
),
])

# 3) index.html：版本参数
p = ROOT / "index.html"
raw = p.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")
n = t.count("?v=0.1.19")
if n != 3:
    print("FAIL ver hits=%d" % n); sys.exit(1)
t = t.replace("?v=0.1.19", "?v=0.1.20")
if crlf: t = t.replace("\n", "\r\n")
p.write_bytes(t.encode("utf-8"))
print("ok index.html ver x%d" % n)
