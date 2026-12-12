# -*- coding: utf-8 -*-
"""0.1.17：壳内平移 / 每臂外端手柄 / 调节态死区 / 预设存钉性质。"""
import sys, pathlib, re

M = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
H = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\index.html")

def load(p):
    raw = p.read_bytes(); crlf = b"\r\n" in raw
    t = raw.decode("utf-8")
    return (t.replace("\r\n", "\n") if crlf else t), crlf

def save(p, t, crlf):
    p.write_bytes((t.replace("\n", "\r\n") if crlf else t).encode("utf-8"))

t, crlf = load(M)
n_ok = 0

def rep(old, new):
    global t, n_ok
    c = t.count(old)
    if c != 1:
        print("FAIL hits=%d\n---\n%s\n---" % (c, old[:160])); sys.exit(1)
    t = t.replace(old, new, 1); n_ok += 1

# 1) draw 之后建壳表
rep("""  TMP.sol = sol; TMP.arms = arms;""",
    """  TMP.sol = sol; TMP.arms = arms;
  buildShell(arms, o);""")

# 2) 壳表 + 判定（插在 outerPt 之前）
rep("""/** 外端抓手：相对钉画在钉上（P），绝对钉画在切点 E（钉是固定标记） */""",
    """// ------------------------------------------------------------------ 壳：方位角 → 最外层半径
// 判定「点是否在螺线围出的蜗牛壳里」。壳 = 外轮廓以内，圈与圈的缝也算内部（用户 m12482 ①A）。
// 720 格足够：0.5° 一档，在 rEnd=1200pt 时弧长约 10pt，远大于 1px。
var SHELL_N = 720;
var shellR = null, shellMinR = 0;
function buildShell(arms, o) {
  if (!st.center || !st.rEnd || !arms || !arms.length) { shellR = null; return; }
  var cx = o ? o.cx : st.center.x, cy = o ? o.cy : st.center.y;
  var tab = new Float32Array(SHELL_N), minr = Infinity;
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
  shellR = tab; shellMinR = isFinite(minr) ? minr : 0;
}
function inShell(p) {
  if (shellR === null || !st.center) return false;
  var dx = p.x - st.center.x, dy = p.y - st.center.y, r = Math.hypot(dx, dy);
  if (r <= shellMinR) return true;          // 圆心附近必在壳内
  var b = Math.floor(((Math.atan2(dy, dx) + TAU) % TAU) / TAU * SHELL_N) % SHELL_N;
  var lim = shellR[b];
  return lim > 0 && r <= lim * 1.02;        // 2% 宽容：锚点之间的弦略短于弧
}
/** 把「主臂上的一个点」变换到第 k 条臂（交替镜像时：奇号臂先镜像再转） */
function armPoint(p, k, n, o) {
  n = Math.max(1, n || 1);
  if (!st.center) return { x: p.x, y: p.y };
  if (st.mirror && n > 1 && (k % 2 === 1)) {
    var psi = (o && o.thetaV != null ? o.thetaV : st.thetaV) + Math.PI / n;
    var q = S.mirrorPoint(p, psi, st.center.x, st.center.y);
    return S.rotPoint(q, TAU * (k - 1) / n, st.center.x, st.center.y);
  }
  return S.rotPoint(p, TAU * k / n, st.center.x, st.center.y);
}

/** 外端抓手：相对钉画在钉上（P），绝对钉画在切点 E（钉是固定标记） */""")

# 3) paintPin 用 armPoint
rep("""  var n = Math.max(1, st.arms), psi = (o ? o.thetaV : 0) + Math.PI / n;
  for (var k = 0; k < n; k++) {
    var pt = { x: st.pin.x, y: st.pin.y, inX: 0, inY: 0, outX: 0, outY: 0 };
    if (st.mirror && n > 1 && (k % 2 === 1)) {
      pt = S.mirrorPoint(pt, psi, st.center.x, st.center.y);
      pt = S.rotPoint(pt, TAU * (k - 1) / n, st.center.x, st.center.y);
    } else {
      pt = S.rotPoint(pt, TAU * k / n, st.center.x, st.center.y);
    }""",
    """  var n = Math.max(1, st.arms);
  for (var k = 0; k < n; k++) {
    var pt = armPoint({ x: st.pin.x, y: st.pin.y }, k, n, o);""")

# 4) 每臂外端手柄
rep("""function outerPt() {
  if (!st.center || !st.rEnd) return null;""",
    """function outerPts() {
  var base = outerPt();
  if (!base) return [];
  var n = Math.max(1, st.arms), o = { thetaV: st.thetaV }, out = [];
  for (var k = 0; k < n; k++) out.push(armPoint({ x: base.x, y: base.y }, k, n, o));
  return out;
}
function outerPt() {
  if (!st.center || !st.rEnd) return null;""")

# 5) paintHandles：非调节态给每条臂一个圆环；相对钉时钉即手柄，不叠环
rep("""  var oh = outerPt();
  if (oh && !st.adjust) {
    var p = d2s(oh.x, oh.y);
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, TAU);
    ctx.fillStyle = '#3f8cff'; ctx.fill();
    ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 6.5, 0, TAU); ctx.stroke();
  }""",
    """  if (st.adjust) return;
  // 相对钉：钉本身就是手柄（实心菱形），再画圆环只会两个形状叠在一起
  if (st.pinKind === 'rel' && st.pinMode === 'tag' && st.pin) return;
  var pts = outerPts();
  for (var i = 0; i < pts.length; i++) {
    var p = d2s(pts[i].x, pts[i].y);
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, TAU);
    ctx.fillStyle = '#3f8cff'; ctx.fill();
    ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 6.5, 0, TAU); ctx.stroke();
  }""")

# 6) 调节态死区：C2/E 15px 内、或离任一抓手 >90px，本次单击无效
rep("""    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;
    if (!g) { setPinAt(d); g = 'p'; }""",
    """    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;
    if (!g) {
      var gp = gripPts();
      if (gp) {
        var s = view.scale || 1;
        var dp = Math.hypot(d.x - gp.p.x, d.y - gp.p.y) * s;
        var dc = Math.hypot(d.x - gp.c2.x, d.y - gp.c2.y) * s;
        var de = Math.hypot(d.x - gp.e.x, d.y - gp.e.y) * s;
        // 死区：贴着 C2/E 但没抓到（9→15px）→ 无效，避免钉跳一下
        if (dc <= 15 || de <= 15) { drag = null; dragGrip = null; return; }
        // 太远：本次单击无效，钉不动（保留「点哪儿钉去哪儿」，但不接无意的点击）
        if (Math.min(dp, dc, de) > 90) { drag = null; dragGrip = null; return; }
      }
      setPinAt(d); g = 'p';
    }""")

# 7) 非调节态：每条臂的手柄都算，其次才是壳
rep("""    var oh = outerPt();
    if (oh && Math.hypot(d.x - oh.x, d.y - oh.y) * view.scale <= 12) {
      drag = { mode: 'scale', had: true, x: d.x, y: d.y, moved: false,
               c0: { x: st.center.x, y: st.center.y }, r0: st.rEnd, thv0: st.thetaV,
               d0: Math.max(1, Math.hypot(oh.x - st.center.x, oh.y - st.center.y)),
               a0: Math.atan2(oh.y - st.center.y, oh.x - st.center.x) };
      $('cv').style.cursor = 'crosshair';
      return;
    }
    if (centerHit(d) || distToArms(d) * view.scale <= 8) {""",
    """    var ohs = outerPts();
    for (var hi = 0; hi < ohs.length; hi++) {
      var oh = ohs[hi];
      if (Math.hypot(d.x - oh.x, d.y - oh.y) * view.scale > 12) continue;
      drag = { mode: 'scale', had: true, x: d.x, y: d.y, moved: false,
               c0: { x: st.center.x, y: st.center.y }, r0: st.rEnd, thv0: st.thetaV,
               d0: Math.max(1, Math.hypot(oh.x - st.center.x, oh.y - st.center.y)),
               a0: Math.atan2(oh.y - st.center.y, oh.x - st.center.x) };
      $('cv').style.cursor = 'crosshair';
      return;
    }
    if (centerHit(d) || inShell(d) || distToArms(d) * view.scale <= 8) {""")

# 8) 预设存钉的性质
rep("""      cutFrac: num(st.cutFrac || 0.2, 4),
      c2: { k: num(st.c2.k, 4), angDeg: num(st.c2.ang * R2D, 2) }""",
    """      cutFrac: num(st.cutFrac || 0.2, 4),
      c2: { k: num(st.c2.k, 4), angDeg: num(st.c2.ang * R2D, 2) },
      kind: st.pinKind""")

rep("""    // 预设只存相对量：载入后不管哪种钉，都按相对量落位
    st.pinRel = { rRatio: p.pin.rRatio, backDeg: p.pin.backDeg, angDeg: p.pin.angDeg };""",
    """    // 预设只存相对量：载入后不管哪种钉，都按相对量落位
    // 「钉的性质」跟着预设走：相对钉继续跟随，绝对钉从落位那一刻起钉死
    if (p.pin.kind === 'rel' || p.pin.kind === 'abs') { st.pinKind = p.pin.kind; savePinKind(); }
    st.pinRel = { rRatio: p.pin.rRatio, backDeg: p.pin.backDeg, angDeg: p.pin.angDeg };""")

# 9) 版本参数
rep("'JS 0.1.16 已加载", "'JS 0.1.17 已加载")

save(M, t, crlf)

h, hc = load(H)
c = h.count("?v=0.1.16")
if c != 3:
    print("FAIL index ?v hits=%d" % c); sys.exit(1)
h = h.replace("?v=0.1.16", "?v=0.1.17")
save(H, h, hc)

print("ok replacements =", n_ok + 1)
