# -*- coding: utf-8 -*-
"""0.1.28：把「画板」从面板里整个拆掉 + 壳按更好的旋转对齐。"""
import pathlib, sys

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")

def rd(p):
    raw = p.read_bytes()
    crlf = b"\r\n" in raw
    t = raw.decode("utf-8")
    if crlf:
        t = t.replace("\r\n", "\n")
    return t, crlf

def wr(p, t, crlf):
    if crlf: t = t.replace("\n", "\r\n")
    p.write_bytes(t.encode("utf-8"))

def sub(t, old, new, name):
    n = t.count(old)
    if n != 1:
        print("FAIL[%s] hits=%d" % (name, n)); sys.exit(1)
    return t.replace(old, new, 1)

JS = ROOT / "js/main.js"
t, crlf = rd(JS)

# 1) 删掉 AB 全局
t = sub(t, "var AB = { left: 0, top: 0, right: 595, bottom: 842 };",
        "// 0.1.28 起没有「画板」：世界坐标就是文档坐标，映射基准固定在原点 (0,0)。", "AB-var")

# 2) loadDoc：不再读画板，页脚改成文档名 + 缩放
t = sub(t, """    AB = {
      left: Math.min(d.ab[0], d.ab[2]), top: Math.min(d.ab[1], d.ab[3]),
      right: Math.max(d.ab[0], d.ab[2]), bottom: Math.max(d.ab[1], d.ab[3])
    };
    // Ai 的 artboardRect 是 [left, top, right, bottom]，top 是「上面」且数值更大（y 向上）。
    // 我们这里把 AB.top 归一成了小数（几何的下边），所以绘制必须翻一次，否则整条曲线上下镜像。
    YFLIP = !d.yDown;
    $('stage-foot').textContent = '画板 ' + Math.round(AB.right - AB.left) + '×' + Math.round(AB.bottom - AB.top) + ' pt · ' + (d.docName || '未命名');""",
        """    // Ai 的 y 轴向上（artboardRect 的 top 数值更大）；方向只影响「上屏」，发给 Ai 的永远是文档坐标。
    YFLIP = !d.yDown;
    $('stage-foot').textContent = (d.docName || '未命名') + ' · ' + Math.round((view.zoom || 1) * 100) + '%';""", "loadDoc")

# 3) layout：默认比例 + 世界原点在画布中心
t = sub(t, """  var pad = 26;
  var abw = AB.right - AB.left, abh = AB.bottom - AB.top;
  var sc = Math.min((w - pad * 2) / abw, (h - pad * 2) / abh);
  sc = sc > 0 ? sc : 1;
  view.scale = sc;
  view.ox = (w - abw * sc) / 2;
  view.oy = (h - abh * sc) / 2;
  view.w = w; view.h = h;""",
        """  // 没有画板：基准比例只按画布大小给一个「大约能看见 1200pt」的默认值，内容靠 fit / 缩放
  var sc = Math.min(w, h) / 1200;
  sc = (sc > 0 && isFinite(sc)) ? clamp(sc, 0.05, 8) : 1;
  view.scale = sc;
  view.ox = w / 2;          // 世界原点 (0,0) 落在画布中心
  view.oy = h / 2;
  view.w = w; view.h = h;""", "layout")

# 4) d2s / s2d：世界原点映射
t = sub(t, """function d2s(x, y) {
  var t = view.scale * (y - AB.top);
  var abhPx = (AB.bottom - AB.top) * view.scale;
  var bx = view.ox + (x - AB.left) * view.scale;
  var by = YFLIP ? view.oy + abhPx - t : view.oy + t;
  return zmap(bx, by);
}
function s2d(x, y) {
  var b = unzmap(x, y);
  var abhPx = (AB.bottom - AB.top) * view.scale;
  var t = (YFLIP ? (view.oy + abhPx - b.y) : b.y - view.oy) / view.scale;
  return { x: AB.left + (b.x - view.ox) / view.scale, y: AB.top + t };
}""",
        """function d2s(x, y) {
  var bx = view.ox + x * view.scale;
  var by = YFLIP ? view.oy - y * view.scale : view.oy + y * view.scale;
  return zmap(bx, by);
}
function s2d(x, y) {
  var b = unzmap(x, y);
  return {
    x: (b.x - view.ox) / view.scale,
    y: (YFLIP ? (view.oy - b.y) : (b.y - view.oy)) / view.scale
  };
}""", "d2s")

# 5) fitView：只并参考 ∪ 螺线
t = sub(t, """  var pts = [{ x: AB.left, y: AB.top }, { x: AB.right, y: AB.bottom }]
    .concat(refPtsForFit()).concat(spiralPtsForFit());""",
        """  var pts = refPtsForFit().concat(spiralPtsForFit());""", "fit")

# 6) zoomAt：直接算基准坐标
t = sub(t, """  var t = view.scale * (d.y - AB.top);
  var abhPx = (AB.bottom - AB.top) * view.scale;
  var bx = view.ox + (d.x - AB.left) * view.scale;
  var by = YFLIP ? view.oy + abhPx - t : view.oy + t;""",
        """  var bx = view.ox + d.x * view.scale;
  var by = YFLIP ? view.oy - d.y * view.scale : view.oy + d.y * view.scale;""", "zoomAt")

# 7) draw：不再画画板
t = sub(t, """  // 画板
  var p0 = d2s(AB.left, AB.top), p1 = d2s(AB.right, AB.bottom);
  ctx.fillStyle = '#1b1b1b';
  ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
  ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 1;
  ctx.strokeRect(p0.x + .5, p0.y + .5, p1.x - p0.x, p1.y - p0.y);

""", "", "draw-artboard")

# 8) 双击落钉：世界没有边界
t = sub(t, """    d.x = clamp(d.x, AB.left + 2, AB.right - 2);
    d.y = clamp(d.y, AB.top + 2, AB.bottom - 2);
""", "", "dblclamp")

# 9) 演示参考：改成世界坐标写死
t = sub(t, """  var W = AB.right - AB.left, H = AB.bottom - AB.top;
  var circle = [], i, a, cx = AB.left + W * 0.36, cy = AB.top + H * 0.34, r = Math.min(W, H) * 0.22;
  for (i = 0; i < 64; i++) { a = i / 64 * Math.PI * 2; circle.push([cx + r * Math.cos(a), cy + r * Math.sin(a), 0, 0, 0, 0]); }
  var qx0 = AB.left + W * 0.14, qy0 = AB.top + H * 0.58, qx1 = AB.left + W * 0.56, qy1 = AB.top + H * 0.86;""",
        """  // 没有画板之后演示件直接写在世界坐标里（围在原点附近）
  var circle = [], i, a, cx = -260, cy = 180, r = 220;
  for (i = 0; i < 64; i++) { a = i / 64 * Math.PI * 2; circle.push([cx + r * Math.cos(a), cy + r * Math.sin(a), 0, 0, 0, 0]); }
  var qx0 = -520, qy0 = -420, qx1 = -60, qy1 = -40;""", "seedref1")

t = sub(t, "  var fx = AB.left + W * 0.74, fy = AB.top + H * 0.66, fr = Math.min(W, H) * 0.15;",
        "  var fx = 360, fy = -240, fr = 150;", "seedref2")

# 10) 导出：删 ab()
t = sub(t, "  fitView: fitView, ab: function () { return AB; },",
        "  fitView: fitView,", "export-ab")

# 11) 版本
t = t.replace("JS 0.1.27 已加载", "JS 0.1.28 已加载")
wr(JS, t, crlf)
print("main.js ok")

# 12) host.jsx：geom 不再回传画板
H = ROOT / "jsx/host.jsx"
h, hcrlf = rd(H)
h = sub(h, "               ab: [abArr[0], abArr[1], abArr[2], abArr[3]], abIndex: abIdx, abCount: doc.artboards.length });",
        "               });", "host-geom")
wr(H, h, hcrlf)
print("host.jsx ok")

# 13) CSS：壳对齐更好的旋转
C = ROOT / "css/main.css"
c, ccrlf = rd(C)
c = sub(c, ".panel{flex:0 0 376px;display:flex;flex-direction:column;border-right:1px solid var(--line);background:var(--bg2)}",
        ".panel{flex:0 0 376px;display:flex;flex-direction:column;border-right:1px solid var(--line);background:var(--bg)}", "css-panel")
c = sub(c, ".head{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid var(--line)}",
        ".head{display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid var(--line);background:var(--bg2)}", "css-head")
c = sub(c, "section{padding:6px 0 10px;border-bottom:1px solid #2f2f2f}",
        "section{padding:6px 0 10px;border-bottom:1px solid var(--line)}", "css-section")
c = sub(c, ".stage{flex:1 1 0;position:relative;background:#1b1b1b;min-width:0;overflow:hidden}",
        ".stage{flex:1 1 0;position:relative;margin:8px;border:1px solid var(--line);border-radius:4px;background:#1b1b1b;min-width:0;overflow:hidden}", "css-stage")
wr(C, c, ccrlf)
print("css ok")

# 14) index.html 版本
I = ROOT / "index.html"
itxt = I.read_text(encoding="utf-8")
n = itxt.count("?v=0.1.27")
if n != 3:
    print("FAIL[v] hits=%d" % n); sys.exit(1)
I.write_text(itxt.replace("?v=0.1.27", "?v=0.1.28"), encoding="utf-8")
print("index ok  hits=", n)
