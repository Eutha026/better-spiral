# -*- coding: utf-8 -*-
"""0.1.21：刷新选区自动框视野；参考中心画出来；尾端/圆心也吸附。"""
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

# P1 刷新选区后自动框一次
rep("""    st.ref = d; st.refOn = true; buildSnap(); refInfo();
    toast('已读入 ' + d.sel + ' 个对象 · ' + d.paths + ' 条路径');""",
"""    st.ref = d; st.refOn = true; buildSnap(); refInfo();
    fitView();                       // 刷新完自动框一次（参考 ∪ 螺线）
    toast('已读入 ' + d.sel + ' 个对象 · ' + d.paths + ' 条路径');""")

# P2 参考中心候选画成小十字
rep("""    // 没有路径的对象（文本/位图/符号）退化成虚线框""",
"""    // 没有路径的对象（文本/位图/符号）退化成虚线框""")

rep("""      ctx.restore();
    }
  });
  ctx.restore();
}
function refRefresh() {""",
"""      ctx.restore();
    }
  });
  // 中心候选：画成小十字（环 + 十字），和锚点的小方点区分开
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
  ctx.restore();
}
function refRefresh() {""")

# P3 拖外端吸附
rep("""  if (drag.mode === 'scale') {
    var sdx = d.x - st.center.x, sdy = d.y - st.center.y;""",
"""  if (drag.mode === 'scale') {
    var spS = snapPt(d);
    if (spS) { d = { x: spS.x, y: spS.y }; st.lastSnap = spS; } else { st.lastSnap = null; }
    var sdx = d.x - st.center.x, sdy = d.y - st.center.y;""")

# P4 拖初始半径吸附
rep("""  if (!st.center) { st.center = { x: drag.x, y: drag.y }; }
  var dx = d.x - st.center.x, dy = d.y - st.center.y;""",
"""  if (!st.center) { st.center = { x: drag.x, y: drag.y }; }
  var spZ = snapPt(d);
  if (spZ) { d = { x: spZ.x, y: spZ.y }; st.lastSnap = spZ; } else { st.lastSnap = null; }
  var dx = d.x - st.center.x, dy = d.y - st.center.y;""")

# P5 单击定圆心时吸附
rep("""    // 还没有螺线：单击只定圆心，半径留给接下来那次拖动
    st.center = s2d(e.clientX - r.left, e.clientY - r.top);
    st.rEnd = null; st.thetaV = null;""",
"""    // 还没有螺线：单击只定圆心，半径留给接下来那次拖动
    var pc = s2d(e.clientX - r.left, e.clientY - r.top);
    var spC = snapPt(pc);
    st.center = spC ? { x: spC.x, y: spC.y } : pc;
    if (spC) toast('圆心已吸附到' + spC.kind);
    st.rEnd = null; st.thetaV = null;""")

# P6 吸附环不再只服务钉子；顺便给个类别标签
rep("""  if (st.lastSnap && dragGrip && st.grip === 'p') {
    var q = d2s(st.lastSnap.x, st.lastSnap.y);
    ctx.beginPath(); ctx.arc(q.x, q.y, 7.5, 0, TAU);
    ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 1.6; ctx.stroke();
  }""",
"""  if (st.lastSnap) {
    var q = d2s(st.lastSnap.x, st.lastSnap.y);
    ctx.beginPath(); ctx.arc(q.x, q.y, 7.5, 0, TAU);
    ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 1.6; ctx.stroke();
    // 吸附类别：锚 / 中心 / 曲线
    var lbl = st.lastSnap.kind === '锚点' ? '锚' : (st.lastSnap.kind === '中心' ? '中心' : '曲线');
    ctx.font = '10px "Segoe UI","Microsoft YaHei UI"';
    ctx.fillStyle = 'rgba(255,180,84,.95)';
    ctx.fillText(lbl, q.x + 10, q.y - 6);
  }""")

# P7 松手清掉吸附态
rep("""  // 已有螺线时单击空白：忽略，不重开也不清空（要重来按 Esc）
  drag = null;""",
"""  // 已有螺线时单击空白：忽略，不重开也不清空（要重来按 Esc）
  st.lastSnap = null;
  drag = null;""")

# P8 版本
rep("var VER = '0.1.20';", "var VER = '0.1.21';")

if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))
print("ok js/main.js (8 replacements)")

H = ROOT / "index.html"
raw = H.read_bytes(); crlf2 = b"\r\n" in raw
h = raw.decode("utf-8").replace("\r\n", "\n")
if h.count("?v=0.1.20") != 3:
    print("FAIL ver"); sys.exit(1)
h = h.replace("?v=0.1.20", "?v=0.1.21")
if crlf2: h = h.replace("\n", "\r\n")
H.write_bytes(h.encode("utf-8"))
print("ok index.html ver x3")
