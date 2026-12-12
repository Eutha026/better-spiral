# -*- coding: utf-8 -*-
import pathlib, sys
p = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = p.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")

old = """  st.ref = {
    sel: 2, paths: 2, anchors: circle.length + sq.length,
    items: [
      { kind: 'PathItem', label: '参考圆', bounds: [cx - r, cy - r, cx + r, cy + r], paths: [{ pts: circle, closed: true }] },
      { kind: 'PathItem', label: '参考方', bounds: [qx0, qy0, qx1, qy1], paths: [{ pts: sq, closed: true }] }
    ]
  };"""

new = """  // 4 锚点的真贝塞尔圆（Ai 里画一个圆就是 4 个锚点）：专门盯闭合段。
  // 若 closePath() 拉直线，这里会出现一条极显眼的弦。
  var K = 0.5522847498;
  var fx = AB.left + W * 0.74, fy = AB.top + H * 0.66, fr = Math.min(W, H) * 0.15;
  var four = [0, 90, 180, 270].map(function (deg) {
    var tt = deg * Math.PI / 180, cc = Math.cos(tt), ss = Math.sin(tt);
    return [fx + fr * cc, fy + fr * ss, fr * K * ss, -fr * K * cc, -fr * K * ss, fr * K * cc];
  });
  st.ref = {
    sel: 3, paths: 3, anchors: circle.length + sq.length + four.length,
    items: [
      { kind: 'PathItem', label: '参考圆', bounds: [cx - r, cy - r, cx + r, cy + r], paths: [{ pts: circle, closed: true }] },
      { kind: 'PathItem', label: '参考方', bounds: [qx0, qy0, qx1, qy1], paths: [{ pts: sq, closed: true }] },
      { kind: 'PathItem', label: '四锚点圆', bounds: [fx - fr, fy - fr, fx + fr, fy + fr], paths: [{ pts: four, closed: true }] }
    ]
  };"""

n = t.count(old)
if n != 1:
    print("FAIL hits=%d" % n); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
p.write_bytes(t.encode("utf-8"))
print("ok seedFakeRef +4 锚点圆")
