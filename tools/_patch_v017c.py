# -*- coding: utf-8 -*-
"""修 buildShell：①按贝塞尔段密集采样填表（锚点太稀，702 个格子填不满）
            ②空格的邻居回填改成「读旧表写新表」，否则原地级联会把一个值扩散到全表。"""
import sys, pathlib

M = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8")
if crlf: t = t.replace("\r\n", "\n")

old = """  var tab = new Float32Array(SHELL_N), minr = Infinity;
  var tagTail = !!(st.pinMode === 'tag' && st.pin);
  for (var i = 0; i < arms.length; i++) {
    var arm = arms[i];
    // tag 的最后一段是「脱轨」的自由尾巴，不算进壳；壳到切点 E 为止
    var last = tagTail ? arm.length - 1 : arm.length;
    for (var k = 0; k < last; k++) {
      var dx = arm[k].x - cx, dy = arm[k].y - cy;
      var r = Math.hypot(dx, dy);
      if (r < minr) minr = r;
      var b = Math.floor(((Math.atan2(dy, dx) + TAU) % TAU) / TAU * SHELL_N) % SHELL_N;
      if (r > tab[b]) tab[b] = r;
    }
  }
  // 覆盖不到的方位角：用左右邻居的最大值回填（宁大勿小，免得漏判）
  for (var pass = 0; pass < 2; pass++) {
    for (var q = 0; q < SHELL_N; q++) {
      if (tab[q] > 0) continue;
      var a = tab[(q + SHELL_N - 1) % SHELL_N], c2 = tab[(q + 1) % SHELL_N];
      tab[q] = Math.max(a, c2);
    }
  }
  shellR = tab; shellMinR = isFinite(minr) ? minr : 0;"""

new = """  var tab = new Float32Array(SHELL_N), minr = Infinity;
  var tagTail = !!(st.pinMode === 'tag' && st.pin);
  function put(x, y) {
    var dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy);
    if (r < minr) minr = r;
    var b = Math.floor(((Math.atan2(dy, dx) + TAU) % TAU) / TAU * SHELL_N) % SHELL_N;
    if (r > tab[b]) tab[b] = r;
  }
  for (var i = 0; i < arms.length; i++) {
    var arm = arms[i];
    // tag 的最后一段是「脱轨」的自由尾巴，不算进壳；壳到切点 E 为止
    var last = tagTail ? arm.length - 1 : arm.length;
    put(arm[0].x, arm[0].y);
    for (var k = 1; k < last; k++) {
      var a0 = arm[k - 1], b0 = arm[k];
      // 每段 12 次采样：0.5° 一格的表，段长通常 < 20°，12 次足够盖满中间格
      for (var s = 1; s <= 12; s++) {
        var u = s / 12, v = 1 - u;
        var x = v * v * v * a0.x + 3 * v * v * u * (a0.x + a0.outX) + 3 * v * u * u * (b0.x + b0.inX) + u * u * u * b0.x;
        var y = v * v * v * a0.y + 3 * v * v * u * (a0.y + a0.outY) + 3 * v * u * u * (b0.y + b0.inY) + u * u * u * b0.y;
        put(x, y);
      }
    }
  }
  // 仍未覆盖的方位角：读旧表、写新表，用左右邻居的最大值回填（宁大勿小）
  for (var pass = 0; pass < 3; pass++) {
    var any = false, next = new Float32Array(SHELL_N);
    for (var q = 0; q < SHELL_N; q++) {
      if (tab[q] > 0) { next[q] = tab[q]; continue; }
      var l = tab[(q + SHELL_N - 1) % SHELL_N], r2 = tab[(q + 1) % SHELL_N];
      next[q] = Math.max(l, r2);
      if (next[q] > 0) any = true;
    }
    tab = next;
    if (!any) break;
  }
  shellR = tab; shellMinR = isFinite(minr) ? minr : 0;"""

if t.count(old) != 1:
    print("FAIL hits=%d" % t.count(old)); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))
print("ok buildShell")
