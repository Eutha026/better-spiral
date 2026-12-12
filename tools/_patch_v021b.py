# -*- coding: utf-8 -*-
"""0.1.21b：把参考的「中心十字」拆出来画在螺旋之上（否则被蓝线盖住，等于看不见）。"""
import sys, pathlib

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
M = ROOT / "js" / "main.js"
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")

def rep(old, new):
    global t
    n = t.count(old)
    if n != 1:
        print("FAIL hits=%d :: %s" % (n, old.split("\n")[0][:70])); sys.exit(1)
    t = t.replace(old, new, 1)

BLOCK = """  // 中心候选：画成小十字（环 + 十字），和锚点的小方点区分开
  if (SNAP && SNAP.centers && SNAP.centers.length) {
    ctx.save();
    ctx.strokeStyle = 'rgba(127,179,213,.85)'; ctx.lineWidth = 1;
    SNAP.centers.forEach(function (c) {
      var q = d2s(c.x, c.y);
      ctx.beginPath();
      ctx.moveTo(q.x - 4, q.y); ctx.lineTo(q.x + 4, q.y);
      ctx.moveTo(q.x, q.y - 4); ctx.lineTo(q.x, q.y + 4);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(q.x, q.y, 2.2, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.restore();
  }
"""
# 1) 从 drawRef 里摘掉
rep(BLOCK, "")

# 2) 新增独立函数，画在螺旋之上
rep("""function refRefresh() {""",
"""function drawRefMarks(ctx) {
  if (!SNAP || !SNAP.centers || !SNAP.centers.length) return;
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(150,205,240,.95)';
  SNAP.centers.forEach(function (c) {
    var q = d2s(c.x, c.y);
    ctx.beginPath();
    ctx.moveTo(q.x - 5, q.y); ctx.lineTo(q.x + 5, q.y);
    ctx.moveTo(q.x, q.y - 5); ctx.lineTo(q.x, q.y + 5);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(q.x, q.y, 2.6, 0, Math.PI * 2); ctx.stroke();
  });
  ctx.restore();
}
function refRefresh() {""")

# 3) 在螺旋之后调用（paintAids 之前，抓手的层级更高）
rep("""  paintAids(ctx);""",
"""  if (st.ref && st.refOn) drawRefMarks(ctx);
  paintAids(ctx);""")

if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))
print("ok")
