/*! 更好的螺旋 · 面板逻辑（CEP / 浏览器两用；无宿主时降级为纯预览） */
(function () {
'use strict';

var VER = '0.5.34';

// ------------------------------------------------------------------ 错误可见化
// CEP 面板里没有控制台：任何未捕获异常如果只进 console，用户看到的就是「点了没反应」。
// 所以全局兜一层：红条显示在面板底部，同时在 CEP 里再落一份日志文件。

/** T3：脚本版本与页面 v= 参数不一致 → 说明 CEP 缓存了 HTML，红字提醒 */
function selfCheck() {
  var s = document.querySelector('script[src*="main.js"]');
  // 脚本被内联时（离线断言页）拿不到 src：那不是缓存问题，跳过即可
  if (!s) return;
  var m = /[?&]v=([0-9.]+)/.exec(s.src || '');
  var pageV = m ? m[1] : '?';
  if (pageV !== VER) showFatal('版本混装：脚本 ' + VER + ' / 页面 v=' + pageV + '（CEP 缓存了 HTML，重开面板）');
}
function logErr(msg) {
  try {
    if (window.__adobe_cep__ && typeof require === 'function') {
      var fs = require('fs'), os = require('os'), path = require('path');
      fs.appendFileSync(path.join(os.tmpdir(), 'betterspiral-err.log'),
        new Date().toISOString() + ' ' + msg + '\n');
    }
  } catch (e) { /* 没有 node 就算了 */ }
}
function showFatal(msg) {
  logErr(msg);
  try {
    var el = document.getElementById('fatal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fatal';
      document.body.appendChild(el);
    }
    el.textContent = String(msg);
    el.style.display = 'block';
  } catch (e) { /* 连 DOM 都没了就没办法了 */ }
}
// ---------------------------------------------------------------- 启动轨迹
// 目的：CEP 里没有控制台时，能靠截图看出「脚本跑到哪一步、点击有没有进到 JS」。
// 点面板底部的版本号会把这个列表显示出来。
var TRACE = [];
function trace(s) {
  var d = new Date();
  var ts = ('0' + d.getSeconds()).slice(-2) + '.' + ('00' + d.getMilliseconds()).slice(-3);
  TRACE.push(ts + '  ' + s);
  if (TRACE.length > 80) TRACE.shift();
}
window.__bsTrace = function () { return TRACE.join('\n'); };

function briefErr(e) {
  if (!e) return '未知错误';
  var s = (e.message || String(e));
  var st = e.stack ? String(e.stack).split('\n').slice(0, 3).join(' | ') : '';
  return s + (st ? '\n' + st : '');
}
window.onerror = function (m, f, l) {
  var where = ' @ ' + String(f || '').split('/').pop() + ':' + l;
  logErr('脚本错误：' + m + where + '\n' + (TRACE.slice(-8).join('\n') || '(无)'));
  // 跨源脚本在 file:// 下只会给出 "Script error."，没有信息量：只落盘，不弹红条
  if (!m || /^Script error\.?$/.test(String(m))) return false;
  showFatal('脚本错误：' + m + where +
              '\n—— 最后几步 ——\n' + (TRACE.slice(-8).join('\n') || '(无)'));
  return false;
};
window.addEventListener('unhandledrejection', function (ev) {
  showFatal('未处理的 Promise 异常：' + briefErr(ev && ev.reason));
});


var S = window.SpiralCore;
var TAU = S.TAU, D2R = S.D2R, R2D = S.R2D;
var $ = function (id) { return document.getElementById(id); };

// ------------------------------------------------------------------ 宿主桥
// 直接走 window.__adobe_cep__（不依赖 CSInterface.js）：浏览器里为 null，自动降级为纯预览
var cep = window.__adobe_cep__ || null;
var hostOK = false, docInfo = null, EXT = '';

function sysPath(kind) {
  try {
    if (cep && cep.getSystemPath) {
      var v = cep.getSystemPath(kind);
      if (v) return String(v);
    }
  } catch (e) {}
  return '';
}
/* CEP 的 getSystemPath 在 2025 版返回 file:///C:/... 形式的 URL，统一转成原生路径 */
function normPath(p) {
  p = String(p == null ? '' : p).trim();
  if (/^file:\/\//i.test(p)) {
    p = p.replace(/^file:\/\//i, '');
    try { p = decodeURIComponent(p); } catch (e) {}
  }
  p = p.replace(/\\/g, '/').replace(/\/+$/, '');
  if (/^\/[A-Za-z]:/.test(p)) p = p.slice(1);
  return p;
}
EXT = normPath(sysPath('extension'));
if (!EXT) {
  var _ud = normPath(sysPath('userData'));
  if (_ud) EXT = _ud + '/Adobe/CEP/extensions/com.eutha.betterspiral';
}

function hostEval(src, cb) {
  if (!cep || !cep.evalScript) { cb('E_NOT_CONNECTED'); return; }
  try {
    cep.evalScript(src, function (r) { cb(r == null ? '' : String(r)); });
  } catch (e) { cb('E_NOT_CONNECTED'); }
}
/** 把宿主脚本注入引擎；注入成功后才谈得上连接 */
function loadHost(cb) {
  if (!cep) { if (cb) cb(false); return; }
  if (!EXT) { if (cb) cb(false); return; }
  hostEval('$.evalFile(' + jsLit(EXT + '/jsx/host.jsx') + ')', function (r) {
    if (cb) cb(String(r).indexOf('E_') !== 0);
  });
}
function jsLit(v) {
  return JSON.stringify(v).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// ------------------------------------------------------------------ 状态
var GOLDEN = S.GOLDEN_GROWTH;
var st = {
  ref: null, refOn: true,          // 参考选区（锚点+骨架），纯面板侧，不进文档
  family: 'arch', turns: 3, growth: GOLDEN, arms: 3, density: 8,
  mirror: false, ccw: true,
  center: null, rEnd: null, thetaV: null,
  pinMode: 'none', pin: null, pinKind: 'rel', pinRel: null, cutFrac: 0.2,
  pins: [], pinIdx: 0,              // 0.5.1 多钉：每条臂一份；上面那几个字段是「当前臂」的视图
  multi: false,                     // 0.5.5 多钉模式：长按第一颗钉之前一律 false，界面与求解都按单钉走
  // 调节态：为 true 时，预览里的任何点击都算「调钉」，不再改圆心/大小
  adjust: false, grip: null,
  c2: { k: 1 / 3, ang: 0 },      // 派生量：每帧由 c2Abs 反算，不再被别处写
  c2Abs: null,                   // 绝对钉的真值：手柄的文档坐标
  c2Rel: { k: 1 / 3, ang: 0 },   // 派生量：由 c2Off 换算出来，给核与预设用
  c2Off: null,                   // 0.5.8 真值：手柄 = 钉 + 这个偏移（臂 0 坐标系）
  c2Axis: null,                  // 本次拖拽的锁定轴（第一次移动时捕获，之后不变）
  ctrlNow: false,                // 拖拽时是否按着 Ctrl（临时自由）
  c2Restore: null,               // 预设载入后用相对量还原一次的暂存
  pick: null,               // 'pin' | null
  editing: null             // 当前预设（对象引用）
};
var view = { scale: 1, ox: 0, oy: 0, w: 0, h: 0, zoom: 1, panX: 0, panY: 0 };
var spaceDown = false;
// 0.1.28 起没有「画板」：世界坐标就是文档坐标，映射基准固定在原点 (0,0)。

// ------------------------------------------------------------------ 小工具
var toastT = 0;
function toast(msg, ms) {
  var el = $('toast');
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(function () { el.classList.remove('on'); }, ms || 2000);
}
function num(v, d) { return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)); }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function setPills(box, val) {
  Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) {
    b.classList.toggle('on', b.getAttribute('data-v') === String(val));
  });
}

// ------------------------------------------------------------------ 文档 / 视口
function loadDoc(force) {
  hostEval('BS.docInfo()', function (r) {
    var d = null;
    try { d = JSON.parse(r); } catch (e) { d = null; }
    if (!d || !d.ok) {
      hostOK = false; docInfo = null;
      $('stage-foot').textContent = cep ? '未连接 Illustrator · 预览可用' : '浏览器预览（无 Illustrator）';
      $('btn-apply').disabled = true;
      layout(); draw();
      return;
    }
    hostOK = true; docInfo = d;
    // Ai 的 y 轴向上（artboardRect 的 top 数值更大）；方向只影响「上屏」，发给 Ai 的永远是文档坐标。
    YFLIP = !d.yDown;
    $('stage-foot').textContent = (d.docName || '未命名') + ' · ' + Math.round((view.zoom || 1) * 100) + '%';
    layout(); draw();
  });
}
function layout() {
  var c = $('cv'), stg = $('stage');
  var dpr = window.devicePixelRatio || 1;
  var w = stg.clientWidth, h = stg.clientHeight;
  if (w < 2 || h < 2) return;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  c.style.width = w + 'px'; c.style.height = h + 'px';
  var ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 没有画板：基准比例只按画布大小给一个「大约能看见 1200pt」的默认值，内容靠 fit / 缩放
  var sc = Math.min(w, h) / 1200;
  sc = (sc > 0 && isFinite(sc)) ? clamp(sc, 0.05, 8) : 1;
  view.scale = sc;
  view.ox = w / 2;          // 世界原点 (0,0) 落在画布中心
  view.oy = h / 2;
  view.w = w; view.h = h;
}
// 文档坐标 ↔ 屏幕坐标。
// 面板内部一律用文档坐标（读取画板得到的那一套），只在画到 canvas 时换算；
// YFLIP 只影响「上屏」的方向，发给 Ai 的永远是文档坐标 —— 所以它只决定预览看起来像不像 Ai。
// 真机若发现整条曲线上下镜像，把这里改成 !docInfo.yDown 即可（一处开关）。
var YFLIP = false;
function zmap(bx, by) {
  var z = view.zoom || 1, cx = view.w / 2, cy = view.h / 2;
  return { x: cx + (bx - cx) * z + (view.panX || 0), y: cy + (by - cy) * z + (view.panY || 0) };
}
function unzmap(x, y) {
  var z = view.zoom || 1, cx = view.w / 2, cy = view.h / 2;
  return { x: cx + (x - (view.panX || 0) - cx) / z, y: cy + (y - (view.panY || 0) - cy) / z };
}
function d2s(x, y) {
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
}
function bboxOf(list) {
  var l = Infinity, t = Infinity, r = -Infinity, b = -Infinity, n = 0;
  (list || []).forEach(function (q) {
    if (!q || !isFinite(q.x) || !isFinite(q.y)) return;
    n++;
    if (q.x < l) l = q.x; if (q.x > r) r = q.x;
    if (q.y < t) t = q.y; if (q.y > b) b = q.y;
  });
  return n ? { l: l, t: t, r: r, b: b } : null;
}
function spiralPtsForFit() {
  var out = [];
  if (!st.center || !st.rEnd) return out;   // 没有螺线就一个点都不要（TMP.arms 可能是上一帧的）
  out.push({ x: st.center.x, y: st.center.y });
  (TMP.arms || []).forEach(function (arm) {
    arm.forEach(function (a) { out.push({ x: a.x, y: a.y }); });
  });
  if (st.pin) out.push({ x: st.pin.x, y: st.pin.y });
  return out;
}
function refPtsForFit() {
  var out = [], r = st.ref;
  if (!r || !r.items) return out;
  r.items.forEach(function (it) {
    (it.paths || []).forEach(function (p) {
      (p.pts || []).forEach(function (q) { out.push({ x: q[0], y: q[1] }); });
    });
  });
  return out;
}
/** 视野自适应：只服务 ⤢ 按钮（自动 fit 已撤）。参考 ∪ 螺线，四周留 8% */
function fitView() {
  layout();          // 先按当前画布尺寸重算 scale / 原点，否则面板改过大小后会算错
  // fit 的目标 = 参考 ∪ 螺线：任何时候都不把正在看的东西挤出视野
  var pts = refPtsForFit().concat(spiralPtsForFit());
  var bb = bboxOf(pts);
  if (!bb) { view.zoom = 1; view.panX = 0; view.panY = 0; draw(); return; }
  // 退化包围盒（单点/细线）补到最小 20pt，免得 scale 爆掉
  if (bb.r - bb.l < 20) { var cx0 = (bb.l + bb.r) / 2; bb.l = cx0 - 10; bb.r = cx0 + 10; }
  if (bb.b - bb.t < 20) { var cy0 = (bb.t + bb.b) / 2; bb.t = cy0 - 10; bb.b = cy0 + 10; }
  view.zoom = 1; view.panX = 0; view.panY = 0;
  var p0 = d2s(bb.l, bb.t), p1 = d2s(bb.r, bb.b);
  var w0 = Math.abs(p1.x - p0.x) || 1, h0 = Math.abs(p1.y - p0.y) || 1;
  var pad = 0.08;
  var z = Math.min(view.w * (1 - pad * 2) / w0, view.h * (1 - pad * 2) / h0);
  if (!isFinite(z) || z <= 0) { view.zoom = 1; view.panX = 0; view.panY = 0; draw(); return; }
  z = clamp(z, 0.05, 60);
  var cx = view.w / 2, cy = view.h / 2;
  var mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
  view.zoom = z;
  view.panX = -(mx - cx) * z;
  view.panY = -(my - cy) * z;
  draw();
}
/** 以屏幕点 (sx,sy) 为锚点缩放：锚点下面的文档位置保持不动 */
function zoomAt(sx, sy, factor) {
  var d = s2d(sx, sy);
  var z = clamp((view.zoom || 1) * factor, 0.05, 60);
  var cx = view.w / 2, cy = view.h / 2;
  var bx = view.ox + d.x * view.scale;
  var by = YFLIP ? view.oy - d.y * view.scale : view.oy + d.y * view.scale;
  view.zoom = z;
  view.panX = sx - (cx + (bx - cx) * z);
  view.panY = sy - (cy + (by - cy) * z);
  draw();
}

// ------------------------------------------------------------------ 参考选区（纯面板侧）
function refInfo() {
  var el = $('ref-info'), tg = $('btn-reftog');
  if (!el) return;
  if (!st.ref) { el.textContent = '参考：无'; if (tg) { tg.disabled = true; } return; }
  if (tg) { tg.disabled = false; tg.textContent = st.refOn ? '隐藏' : '显示'; }
  el.textContent = '参考：' + st.ref.sel + ' 个对象 · ' + st.ref.paths + ' 条路径 · ' + st.ref.anchors + ' 个锚点';
}
function drawRef(ctx) {
  var r = st.ref;
  ctx.save();
  ctx.strokeStyle = '#6a6a6a'; ctx.lineWidth = 1; ctx.lineJoin = 'round';
  ctx.fillStyle = '#8a8a8a';
  (r.items || []).forEach(function (it) {
    (it.paths || []).forEach(function (p) {
      var pts = p.pts || [];
      if (pts.length < 2) return;
      ctx.beginPath();
      var s0 = d2s(pts[0][0], pts[0][1]);
      ctx.moveTo(s0.x, s0.y);
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i];
        var c1 = d2s(a[0] + (a[4] || 0), a[1] + (a[5] || 0));
        var c2 = d2s(b[0] + (b[2] || 0), b[1] + (b[3] || 0));
        var e = d2s(b[0], b[1]);
        ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, e.x, e.y);
      }
      if (p.closed) {
        // closePath() 只会拉直线：4 锚点的圆会变成「3/4 圆 + 一段弦」（2026-12-09 实测）。
        // 闭合段必须自己按贝塞尔画：末点出柄 + 首点入柄 + 首点。
        var aL = pts[pts.length - 1], bF = pts[0];
        var cc1 = d2s(aL[0] + (aL[4] || 0), aL[1] + (aL[5] || 0));
        var cc2 = d2s(bF[0] + (bF[2] || 0), bF[1] + (bF[3] || 0));
        var ee = d2s(bF[0], bF[1]);
        ctx.bezierCurveTo(cc1.x, cc1.y, cc2.x, cc2.y, ee.x, ee.y);
        ctx.closePath();
      }
      ctx.stroke();
      // 锚点：小方点，比螺旋的橙点更小更暗
      for (var k = 0; k < pts.length; k++) {
        var q = d2s(pts[k][0], pts[k][1]);
        ctx.fillRect(q.x - 1, q.y - 1, 2, 2);
      }
    });
    // 没有路径的对象（文本/位图/符号）退化成虚线框
    if ((!it.paths || !it.paths.length) && it.bounds) {
      var a1 = d2s(it.bounds[0], it.bounds[1]), a2 = d2s(it.bounds[2], it.bounds[3]);
      ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = '#4a4a4a';
      ctx.strokeRect(Math.min(a1.x, a2.x) + .5, Math.min(a1.y, a2.y) + .5, Math.abs(a2.x - a1.x), Math.abs(a2.y - a1.y));
      ctx.restore();
    }
  });
  ctx.restore();
}
function drawRefMarks(ctx) {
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
function refRefresh() {
  var el = $('ref-info');
  if (!hostOK) { toast('未连接 Illustrator'); return; }
  if (el) el.textContent = '参考：读取中…';
  hostEval('BS.geom()', function (r) {
    var d = null;
    try { d = JSON.parse(r); } catch (e) { d = null; }
    if (!d) { st.ref = null; SNAP = null; refInfo(); toast('刷新失败：宿主没返回 JSON'); return; }
    if (!d.ok) {
      st.ref = null; SNAP = null; refInfo(); draw();
      toast(d.msg === 'empty' ? '选区为空，参考已清除' : ('刷新失败：' + (d.msg || '未知')));
      return;
    }
    st.ref = d; st.refOn = true; buildSnap(); refInfo();
    layout();
    fitView();                       // 刷新完自动框一次（参考 ∪ 螺线）
    toast('已读入 ' + d.sel + ' 个对象 · ' + d.paths + ' 条路径');
  });
}

// ------------------------------------------------------------------ 钉的两种性质
/* 相对钉（默认）：形状参数是主数据，钉只是投影 —— 只要没改螺线，几何一个数都不变。
   绝对钉：钉的坐标是主数据，相对量每次现算 —— 改圆心或大小都会让形状按钉重解。
   切换只做一次表示转换：不在切换的瞬间重解，也不让曲线位移。 */
var PINKEY = 'bs.pinkind.v1';
function loadPinKind() {
  // 0.5.4：绝对钉不跨会话记住——每次开面板都从「相对」开始，顺手清掉历史遗留的键
  try { localStorage.removeItem(PINKEY); } catch (e) {}
  st.pinKind = 'rel';
}
function savePinKind() { try { localStorage.removeItem(PINKEY); } catch (e) {} }
/** 相对量 → 文档坐标（只服务「末端脱轨」：钉允许甩到外端之外） */
function pinFromRel(pr) {
  if (!pr || !st.center || !st.rEnd || st.pinMode !== 'tag') return null;
  var a = st.thetaV + (pr.angDeg || 0) * D2R;
  var r = clamp(pr.rRatio, 0.02, 3) * st.rEnd;
  return { x: st.center.x + r * Math.cos(a), y: st.center.y + r * Math.sin(a) };
}
/** 文档坐标 → 相对量（只在切换性质、换钉模式、落钉时用一次） */
function pinToRel(P) {
  if (!P || !st.center || !st.rEnd || st.pinMode !== 'tag') return null;
  var dx = P.x - st.center.x, dy = P.y - st.center.y, d = Math.hypot(dx, dy);
  if (d < 1e-9) return null;
  var a = Math.atan2(dy, dx);
  return { rRatio: clamp(d / st.rEnd, 0.02, 3),
           angDeg: ((a - st.thetaV) * R2D + 540) % 360 - 180 };
}
/* ---------------------------------------------------------------- 多钉（0.5.1）
   每条臂一份钉，存在 st.pins[k]，坐标一律是「臂 0 坐标系」（也就是本体的坐标系）；
   画到第 k 条臂时再走一次 armPoint。绝对钉另存文档坐标 pinAbs，解之前用 invArmPoint 变回去。
   st.pin / st.pinRel / st.cutFrac / st.c2Rel / st.c2Abs 只是「当前臂」的视图，老的交互代码照旧读它们。 */
var PINCOL = ['#7ee787', '#79c0ff', '#ffb454', '#ff7eb6', '#d2a8ff', '#56d4dd', '#f0883e', '#a5d6ff'];
function blankPin() {
  return { rel: null, pinAbs: null, cutFrac: 0.2, linked: true,
           c2Rel: { k: 1 / 3, ang: 0 }, c2Abs: null, c2Off: null, kind: 'rel' };
}
function clonePin(p) {
  p = p || blankPin();
  return { rel: p.rel ? { rRatio: p.rel.rRatio, angDeg: p.rel.angDeg } : null,
           pinAbs: p.pinAbs ? { x: p.pinAbs.x, y: p.pinAbs.y } : null,
           cutFrac: p.cutFrac == null ? 0.2 : p.cutFrac,
           c2Rel: p.c2Rel ? { k: p.c2Rel.k, ang: p.c2Rel.ang } : { k: 1 / 3, ang: 0 },
           c2Abs: p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null,
           c2Off: p.c2Off ? { dx: p.c2Off.dx, dy: p.c2Off.dy } : null,
           linked: !!p.linked, kind: p.kind === 'abs' ? 'abs' : 'rel' };
}
/** 保证 pins 至少有 arms 份；臂数变多时新增的臂继承臂 0（否则一开多钉就是几条光溜溜的臂） */
function ensurePins() {
  var n = Math.max(1, Math.round(st.arms || 1));
  if (!Array.isArray(st.pins)) st.pins = [];
  if (!st.pins.length) {
    var p0 = blankPin();
    if (st.pinRel) p0.rel = { rRatio: st.pinRel.rRatio, angDeg: st.pinRel.angDeg || 0 };
    if (st.cutFrac != null) p0.cutFrac = st.cutFrac;
    if (st.c2Rel) p0.c2Rel = { k: st.c2Rel.k, ang: st.c2Rel.ang };
    if (st.c2Abs) p0.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };
    if (st.c2Off) p0.c2Off = { dx: st.c2Off.dx, dy: st.c2Off.dy };
    if (st.pinKind === 'abs' && st.pin) p0.pinAbs = { x: st.pin.x, y: st.pin.y };
    st.pins = [p0];
  }
  // 新增的臂：相对钉共用同一个对象（对称），绝对钉必须各自一份坐标（0.5.12）
  while (st.pins.length < n) {
    if (st.pinKind === 'abs') {
      var ka = st.pins.length;
      var qa = clonePin(st.pins[0]); qa.linked = false;
      if (st.pins[0].pinAbs) qa.pinAbs = armPoint(st.pins[0].pinAbs, ka, n, { thetaV: st.thetaV });
      // 手柄也要跟着这条臂转；只转钉不转手柄 = 每颗钉的手柄各歪一份，点进去才自愈
      if (st.pins[0].c2Abs) qa.c2Abs = armPoint(st.pins[0].c2Abs, ka, n, { thetaV: st.thetaV });
      qa.c2Off = null;
      st.pins.push(qa);
    } else st.pins.push(st.pins[0]);
  }
  if (st.pinIdx >= st.pins.length) st.pinIdx = 0;
  return st.pins;
}
/** pins[pinIdx] → 视图字段 */
function loadActivePin() {
  ensurePins();
  var p = st.pins[st.pinIdx];
  if (!p) return;
  st.pinKind = p.kind === 'abs' ? 'abs' : 'rel';   // 0.5.20：性质下沉到每颗钉
  st.pinRel = p.rel ? { rRatio: p.rel.rRatio, angDeg: p.rel.angDeg } : null;
  st.cutFrac = p.cutFrac == null ? 0.2 : p.cutFrac;
  st.c2Rel = p.c2Rel ? { k: p.c2Rel.k, ang: p.c2Rel.ang } : { k: 1 / 3, ang: 0 };
  st.c2 = { k: st.c2Rel.k, ang: st.c2Rel.ang };
  st.c2Abs = p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null;
  st.c2Off = p.c2Off ? { dx: p.c2Off.dx, dy: p.c2Off.dy } : null;
  var nA2 = Math.max(1, Math.round(st.arms || 1));
  st.pin = (st.pinKind === 'abs' && p.pinAbs)
    ? (st.center ? invArmPoint(p.pinAbs, st.pinIdx, nA2) : { x: p.pinAbs.x, y: p.pinAbs.y })
    : pinFromRel(st.pinRel);
}
/** 0.5.12：绝对钉按臂隔离 —— 每颗钉各有自己的文档坐标，互不牵连。
    进绝对钉的那一刻，把当前一颗按各臂的旋转位置展开成 n 份（默认就是 120° 分开）。 */
function isolateAbsPins() {
  if (!st.multi || !Array.isArray(st.pins) || !st.pins.length) return;
  var n = Math.max(1, Math.round(st.arms || 1));
  var src = st.pins[st.pinIdx] || st.pins[0];
  var P0 = src && src.pinAbs ? { x: src.pinAbs.x, y: src.pinAbs.y } : null;
  if (!P0) return;
  // 0.5.30：先把「源那颗钉」的位置退回臂 0 系，再往各臂分发 —— 否则源钉自己的文档坐标
  // 会被 armPoint 再转一次，每点一次「绝对」就多转一个臂角（用户看到的顺位循环）。
  var P0a = st.center ? invArmPoint(P0, st.pinIdx, n, { thetaV: st.thetaV }) : { x: P0.x, y: P0.y };
  var C0a = (src.c2Abs && st.center) ? invArmPoint(src.c2Abs, st.pinIdx, n, { thetaV: st.thetaV }) : (src.c2Abs ? { x: src.c2Abs.x, y: src.c2Abs.y } : null);
  var out = [];
  for (var k = 0; k < n; k++) {
    var q = clonePin(src);
    q.linked = false;
    // 0.5.23：克隆时保住各自的性质，别让「当前这颗」把三颗刷成同一个值
    q.kind = (st.pins[k] && st.pins[k].kind) || 'rel';
    // pinAbs / c2Abs 一律是文档坐标；armPoint 把「臂 0 的那一点」转到第 k 条臂上。
    // 只转钉、不转手柄，第一次切绝对钉时每颗钉的手柄就会各自歪一份（点进去才自愈）。
    q.pinAbs = st.center ? armPoint(P0a, k, n, { thetaV: st.thetaV }) : { x: P0.x, y: P0.y };
    if (C0a) q.c2Abs = st.center ? armPoint(C0a, k, n, { thetaV: st.thetaV }) : { x: C0a.x, y: C0a.y };
    q.c2Off = null;   // 偏移是相对钉的，统一由 c2Abs 反算，免得两份真值打架
    out.push(q);
  }
  st.pins = out;
  if (st.pins[st.pinIdx]) st.pin = { x: st.pins[st.pinIdx].pinAbs.x, y: st.pins[st.pinIdx].pinAbs.y };
}
/** 切回相对钉 = 回到对称组：三条臂重新共用一个对象 */
function relinkPins() {
  if (!st.multi || !Array.isArray(st.pins) || !st.pins.length) return;
  var m = clonePin(st.pins[st.pinIdx] || st.pins[0]);
  m.linked = true;
  if (st.pinRel) m.rel = { rRatio: st.pinRel.rRatio, angDeg: st.pinRel.angDeg || 0 };
  for (var k = 0; k < st.pins.length; k++) st.pins[k] = m;
}

/** 视图字段 → pins[pinIdx] */
function saveActivePin() {
  if (st.pinMode === 'none' || !Array.isArray(st.pins) || !st.pins[st.pinIdx]) return;
  var p = st.pins[st.pinIdx];
  if (st.pinRel) p.rel = { rRatio: st.pinRel.rRatio, angDeg: st.pinRel.angDeg || 0 };
  if (st.cutFrac != null) p.cutFrac = st.cutFrac;
  if (st.c2Rel) p.c2Rel = { k: st.c2Rel.k, ang: st.c2Rel.ang };
  if (st.c2Abs) p.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };
  if (st.c2Off) p.c2Off = { dx: st.c2Off.dx, dy: st.c2Off.dy };
  // 0.5.24：绝对钉存的是文档坐标，st.pin 是臂 0 系 → 写回前必须换算（否则切走一颗就把它的坐标写坏）
  if (st.pinKind === 'abs' && st.pin) {
    p.pinAbs = st.center
      ? armPoint(st.pin, st.pinIdx, Math.max(1, Math.round(st.arms || 1)), { thetaV: st.thetaV })
      : { x: st.pin.x, y: st.pin.y };
  }
}
/** 0.5.17：只把第 k 条臂并回对称组，其余臂不动（多钉形态下 Delete 用它） */
function relinkOne(k) {
  if (!Array.isArray(st.pins) || !st.pins.length) return false;
  if (!(k >= 0 && k < st.pins.length)) return false;
  var master = null;
  for (var i = 0; i < st.pins.length; i++) {
    if (i !== k && st.pins[i] && st.pins[i].linked) { master = st.pins[i]; break; }
  }
  if (master) { st.pins[k] = master; return true; }
  // 组已经不存在（全员独立）：用这条臂自己重新立一个组，它就成为组主
  var m = clonePin(st.pins[k]);
  m.linked = true;
  st.pins[k] = m;
  return true;
}

/** 调节态里换一条臂来调 */
function switchPinIdx(k) {
  if (k === st.pinIdx) return;
  saveActivePin();
  st.pinIdx = k;
  st.c2Axis = null;
  loadActivePin();
  // 绝对钉：第 k 颗第一次被点开时，库里可能还没有它自己的手柄坐标（c2Abs=null），
  // 于是 c2AfterSolve 退回到臂 0 的相对量 → 手柄落在转错的位置，点第二下才自愈。
  // 这里在激活的当下就按臂 k 把这根手柄算出来，第一帧就是对的。
  var nA = Math.max(1, Math.round(st.arms || 1));
  if (st.pinKind === 'abs' && st.multi && k > 0 && st.center && st.pins && st.pins[k]) {
    if (!st.pins[k].c2Abs) {
      var src0 = st.pins[0] && st.pins[0].c2Abs;
      var base0 = src0 || st.c2Abs;
      if (base0) {
        st.pins[k].c2Abs = armPoint(base0, k, nA, { thetaV: st.thetaV });
        st.pins[k].c2Off = null;
        st.c2Abs = { x: st.pins[k].c2Abs.x, y: st.pins[k].c2Abs.y };
      }
    }
  }
  syncUI(); draw();
}
/** armPoint 的逆：文档坐标 → 臂 0 坐标系 */
function invArmPoint(p, k, n, o) {
  n = Math.max(1, n || 1);
  if (!st.center || !p) return p ? { x: p.x, y: p.y } : null;
  var c = st.center;
  if (st.mirror && n > 1 && (k % 2 === 1)) {
    var psi = (o && o.thetaV != null ? o.thetaV : st.thetaV) + Math.PI / n;
    var q = S.rotPoint(p, -TAU * (k - 1) / n, c.x, c.y);
    return S.mirrorPoint(q, psi, c.x, c.y);
  }
  return S.rotPoint(p, -TAU * k / n, c.x, c.y);
}
/** 第 k 条臂的抓手（文档坐标）：相对钉 = 钉本身，绝对钉 = 切点 E */
function pinHandlePt(k) {
  if (!st.multi) {
    var s1 = TMP.sol && TMP.sol.pin;
    if (!s1 || s1.mode !== 'tag') return null;
    return st.pinKind === 'abs' ? { x: s1.E.x, y: s1.E.y } : { x: s1.P.x, y: s1.P.y };
  }
  var n = Math.max(1, Math.round(st.arms || 1));
  var ps = TMP.sol && TMP.sol.pins, tg = ps && ps[k];
  if (!tg || tg.mode !== 'tag') return null;
  return armPoint(st.pinKind === 'abs' ? tg.E : tg.P, k, n, { thetaV: st.thetaV });
}
/** 第 k 条臂的钉（文档坐标）：画图用 */
function pinDocPt(k) {
  if (!st.multi) return st.pin ? { x: st.pin.x, y: st.pin.y } : null;
  var n = Math.max(1, Math.round(st.arms || 1)), o = { thetaV: st.thetaV };
  var ps = TMP.sol && TMP.sol.pins, tg = ps && ps[k];
  if (tg && tg.mode === 'tag') return armPoint(tg.P, k, n, o);
  var p = st.pins && st.pins[k];
  var base = p && p.rel ? pinFromRel(p.rel) : null;
  return base ? armPoint(base, k, n, o) : null;
}
/** 调节态：点到哪条臂的钉（-1 = 没点到） */
function hitAnyPin(d) {
  var n = Math.max(1, Math.round(st.arms || 1));
  var tol = 10 / ((view.scale || 1) * (view.zoom || 1));
  for (var k = 0; k < n; k++) {
    var q = pinHandlePt(k);
    if (q && Math.hypot(d.x - q.x, d.y - q.y) <= tol) return k;
    // 绝对钉的 pinHandlePt 给的是切点 E；用户眼睛看到的是画出来的那颗钉，
    // 所以绝对钉下钉本身也要算命中，否则「看得见、点不动」。相对钉不加强，免得抢走原有命中。
    if (st.pinKind === 'abs') {
      var q2 = pinDocPt(k);
      if (q2 && Math.hypot(d.x - q2.x, d.y - q2.y) <= tol) return k;
    }
  }
  return -1;
}
/** 相对钉：每次绘制前从参数重建 st.pin，保证「没改螺线 ⇒ 几何不变」 */
function syncPin() {
  if (st.pinMode === 'none') return;
  // 单钉模式：一颗钉，三条臂由核按臂旋转（0.1.28 那条路），多钉的数据一格都不碰
  if (!st.multi) {
    if (st.pinKind === 'rel') {
      var P0 = pinFromRel(st.pinRel);
      if (P0) st.pin = P0;
    }
    return;
  }
  ensurePins();
  var p = st.pins[st.pinIdx];
  if (!p) return;
  // 脱钉点跟钉的性质无关：两种钉都要写回，否则绝对钉下拖 E 拖不动（0.5.2 bug）
  if (st.cutFrac != null) p.cutFrac = st.cutFrac;
  if (st.c2Off) p.c2Off = { dx: st.c2Off.dx, dy: st.c2Off.dy };
  if (st.pinKind === 'rel') {
    if (st.pinRel) p.rel = st.pinRel;
    if (st.c2Rel) p.c2Rel = { k: st.c2Rel.k, ang: st.c2Rel.ang };
    // 0.5.23：组里的臂现在是各自的对象（切绝对时被拆开过），组主一动就把相对量同步过去
    if (p.linked && Array.isArray(st.pins)) {
      for (var i5 = 0; i5 < st.pins.length; i5++) {
        var q5 = st.pins[i5];
        if (i5 === st.pinIdx || !q5 || q5 === p || !q5.linked || q5.kind === 'abs') continue;
        q5.rel = p.rel; q5.cutFrac = p.cutFrac; q5.c2Rel = p.c2Rel;
      }
    }
    var P = pinFromRel(p.rel);
    if (P) st.pin = P;
  } else if (st.pin) {
    // 0.5.23：st.pin 是「臂 0 坐标系」里的点，pinAbs 要存文档坐标，否则第 k 条臂写进去的是臂 0 的位置
    var nA0 = Math.max(1, Math.round(st.arms || 1));
    p.pinAbs = st.center ? armPoint(st.pin, st.pinIdx, nA0, { thetaV: st.thetaV })
                         : { x: st.pin.x, y: st.pin.y };
    if (st.c2Abs) p.c2Abs = { x: st.c2Abs.x, y: st.c2Abs.y };
  }
}

/* ---------------------------------------------------------------- 参考吸附（N1）
   参考只提供几何：锚点、对象包围盒中心、闭合子路径质心、以及路径上的任意点。
   命中半径 12 屏幕像素；吸附成功 = 钉自动转绝对（从此钉死），若吸在曲线上则把手柄甩到切线方向。 */
var SNAP = null;
function buildSnap() {
  SNAP = null;
  var r = st.ref;
  var items = (r && r.items) || [];
  var segs = [], anchors = [], centers = [];
  function pushC(x, y) {
    for (var i = 0; i < centers.length; i++) {
      if (Math.hypot(centers[i].x - x, centers[i].y - y) < 0.5) return;
    }
    centers.push({ x: x, y: y });
  }
  function seg(a, b) {
    var c1 = { x: a[0] + (a[4] || 0), y: a[1] + (a[5] || 0) };
    var c2 = { x: b[0] + (b[2] || 0), y: b[1] + (b[3] || 0) };
    segs.push({ p0: { x: a[0], y: a[1] }, c1: c1, c2: c2, p3: { x: b[0], y: b[1] } });
  }
  items.forEach(function (it) {
    if (it.bounds) pushC((it.bounds[0] + it.bounds[2]) / 2, (it.bounds[1] + it.bounds[3]) / 2);
    (it.paths || []).forEach(function (p) {
      var pts = p.pts || [];
      if (pts.length < 2) return;
      pts.forEach(function (q) {
        // 手柄一起带上：吸附到锚点时要用它算切线（圆左右端点的切线就是竖直的）
        anchors.push({ x: q[0], y: q[1],
                       rx: q[4] || 0, ry: q[5] || 0, lx: q[2] || 0, ly: q[3] || 0 });
      });
      for (var i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1]);
      if (p.closed) {
        seg(pts[pts.length - 1], pts[0]);
        // 闭合路径的质心：用锚点做面积加权的多边形质心，比包围盒中心更像「视觉上的中心」
        var A = 0, cx = 0, cy = 0;
        for (var k = 0; k < pts.length; k++) {
          var a = pts[k], b = pts[(k + 1) % pts.length];
          var cr = a[0] * b[1] - b[0] * a[1];
          A += cr; cx += (a[0] + b[0]) * cr; cy += (a[1] + b[1]) * cr;
        }
        if (Math.abs(A) > 1e-9) pushC(cx / (3 * A), cy / (3 * A));
      }
    });
  });
  // 螺线自己的圆心也进池（参考优先：同距时先到先得，参考先 push）
  if (st.center) centers.push({ x: st.center.x, y: st.center.y, self: true });
  SNAP = { segs: segs, anchors: anchors, centers: centers };
}
function segAt(s, t) {
  var u = 1 - t;
  var a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * s.p0.x + b * s.c1.x + c * s.c2.x + d * s.p3.x,
           y: a * s.p0.y + b * s.c1.y + c * s.c2.y + d * s.p3.y };
}
function segTan(s, t) {
  var u = 1 - t;
  var x = 3 * u * u * (s.c1.x - s.p0.x) + 6 * u * t * (s.c2.x - s.c1.x) + 3 * t * t * (s.p3.x - s.c2.x);
  var y = 3 * u * u * (s.c1.y - s.p0.y) + 6 * u * t * (s.c2.y - s.c1.y) + 3 * t * t * (s.p3.y - s.c2.y);
  var l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}
/** 最近点：锚点/中心优先（12px），其次曲线（先 24 点粗扫，再三分收紧） */
function snapPt(p) {
  if (!SNAP) return null;
  var tol = 12 / ((view.scale || 1) * (view.zoom || 1)), i, q, d, best = null;
  for (i = 0; i < SNAP.anchors.length; i++) {
    q = SNAP.anchors[i]; d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= tol && (!best || d < best.d)) {
      // 锚点的切线用它自己的手柄算：出柄优先，否则入柄反向；都是零=尖角，交给弦兜底
      var tx = 0, ty = 0;
      if (q.rx * q.rx + q.ry * q.ry > 1e-12) { tx = q.rx; ty = q.ry; }
      else if (q.lx * q.lx + q.ly * q.ly > 1e-12) { tx = -q.lx; ty = -q.ly; }
      var tl = Math.hypot(tx, ty);
      best = { x: q.x, y: q.y, d: d, kind: '锚点',
               tangent: tl > 1e-12 ? { x: tx / tl, y: ty / tl } : null };
    }
  }
  for (i = 0; i < SNAP.centers.length; i++) {
    q = SNAP.centers[i]; d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= tol && (!best || d < best.d)) {
      best = { x: q.x, y: q.y, d: d, kind: q.self ? '圆心' : '中心', tangent: null };
    }
  }
  if (best) return best;
  var bd = Infinity, bs = null, bt = 0;
  for (i = 0; i < SNAP.segs.length; i++) {
    var s = SNAP.segs[i];
    for (var k = 0; k <= 24; k++) {
      q = segAt(s, k / 24); d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < bd) { bd = d; bs = s; bt = k / 24; }
    }
  }
  if (!bs || bd > tol) return null;
  var lo = Math.max(0, bt - 1 / 24), hi = Math.min(1, bt + 1 / 24);
  for (i = 0; i < 18; i++) {
    var m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    var q1 = segAt(bs, m1), q2 = segAt(bs, m2);
    if (Math.hypot(p.x - q1.x, p.y - q1.y) < Math.hypot(p.x - q2.x, p.y - q2.y)) hi = m2; else lo = m1;
  }
  var tf = (lo + hi) / 2, qq = segAt(bs, tf);
  return { x: qq.x, y: qq.y, d: Math.hypot(p.x - qq.x, p.y - qq.y), kind: '曲线', tangent: segTan(bs, tf) };
}
/** 绝对钉的 c2Abs 是文档坐标，而 tg.P / tg.E 在臂 0 坐标系；
    非 0 号臂要先转回去算 k/ang，算完再转回来存。转不回去就是「手柄跟着转一圈」。 */
function c2Arm0(q) {
  return q;   // 0.5.34：c2Abs 一律文档坐标
}
function c2Doc(q) {
  if (!q) return q;
  var n = Math.max(1, Math.round(st.arms || 1));
  if (st.multi && st.pinIdx > 0 && st.center) {
    return armPoint(q, st.pinIdx, n, { thetaV: st.thetaV });
  }
  return q;
}
/** 弦方向 b（P→E）与某方向的夹角；核里 C2 = P + rot(b, ang)·d·k */
function c2AngleTo(P, E, vx, vy) {
  var dx = E.x - P.x, dy = E.y - P.y, d = Math.hypot(dx, dy) || 1;
  var bx = dx / d, by = dy / d;
  return Math.atan2(bx * vy - by * vx, bx * vx + by * vy);
}
/** 0.5.8：手柄的唯一真值是「相对钉位置的固定偏移」，两种钉同一套。
    脱钉点怎么拖、C1 怎么变，手柄都不跟着甩；只有钉自己动，它才动。 */
function setC2(p) {
  if (!p) { st.c2Abs = null; st.c2Off = null; return; }
  // 0.5.34：手柄只有一个真值，p 就是画出来那个点（文档坐标），原样存。
  // 旧版这里又做了一次坐标转换，实测让 abs=(-73.2,152.1) 而画出来是 (168.3,-12.7)，差 120°。
  st.c2Abs = { x: p.x, y: p.y };
  st.c2Off = null;
}
function c2OffAbs() {
  return null;   // 0.5.34：偏移这条路已废弃
}
/** 由 (k, ang) 反算手柄的文档坐标 */
function c2PointAt(P, E, k, ang) {
  var dx = E.x - P.x, dy = E.y - P.y, d = Math.hypot(dx, dy);
  if (!(d > 1e-9)) return null;
  var bx = dx / d, by = dy / d;
  var ux = bx * Math.cos(ang) - by * Math.sin(ang);
  var uy = bx * Math.sin(ang) + by * Math.cos(ang);
  return { x: P.x + ux * d * k, y: P.y + uy * d * k };
}
/** 解完之后归一：相对钉让手柄跟着本体走；绝对钉把手柄钉死在文档坐标里（必要时补解一次） */
function c2AfterSolve(o, sol) {
  if (st.pinMode !== 'tag' || !sol || !sol.pin || sol.pin.mode !== 'tag' || !sol.pin.d) return sol;
  var tg = sol.pin;
  if (st.c2Restore) {                       // 预设载入：相对量优先
    st.c2Rel = { k: st.c2Restore.k, ang: st.c2Restore.ang };
    setC2(c2PointAt(tg.P, tg.E, st.c2Rel.k, st.c2Restore.ang));
    st.c2Restore = null;
  }
  // 0.5.34：相对钉 —— 形状参数（k, ang）是主数据。解算早就用它了（pinRatio 里赋值），
  // 这里只把手柄坐标按当前 P/E 重算一次给绘制用；绝不反过来用坐标去改写 k/ang。
  if (st.pinKind === 'rel' && st.c2Rel) {
    st.c2 = { k: st.c2Rel.k, ang: st.c2Rel.ang };
    if (st.grip !== 'c2') {
      var qR = c2PointAt(tg.P, tg.E, st.c2Rel.k, st.c2Rel.ang);
      if (qR) st.c2Abs = { x: qR.x, y: qR.y };
    }
    return sol;
  }
  // 0.5.8：两种钉同一套 —— 先用偏移算出绝对坐标，再反算 (k, ang) 喂给核
  if (st.c2Abs) {
    var c2f = c2Arm0(st.c2Abs);
    var px = c2f.x - tg.P.x, py = c2f.y - tg.P.y;
    var ll = Math.hypot(px, py);
    var k2 = ll / tg.d;
    var a2 = ll < 1e-9 ? 0 : c2AngleTo(tg.P, tg.E, px / ll, py / ll);
    var kOld = (o.pin.c2 && isFinite(o.pin.c2.k)) ? o.pin.c2.k : null;
    var aOld = (o.pin.c2 && isFinite(o.pin.c2.ang)) ? o.pin.c2.ang : null;
    st.c2 = { k: k2, ang: a2 };
    st.c2Rel = { k: k2, ang: a2 };
    // 补解一次：让解出来的 C2 正好落在 c2Abs 上（否则用的是上一次求解的 P/E）
    if (kOld === null || Math.abs(k2 - kOld) > 1e-12 || Math.abs(a2 - aOld) > 1e-12) {
      o.pin = { mode: 'tag', x: tg.P.x, y: tg.P.y, cutFrac: o.pin.cutFrac, c2: { k: k2, ang: a2 } };
      if (o.pins) o.pins[o.pinIdx] = o.pin;      // 只补解当前臂，其余臂的输入原样
      sol = S.solve(o);
    }
  } else {
    st.c2 = { k: st.c2Rel.k, ang: st.c2Rel.ang };
    if (st.pinKind === 'rel' && !(st.grip === 'c2')) {
      // 0.5.34：相对钉的形状参数是主数据，手柄每帧由 (k,ang) 相对 P/E 现算 ——
      // 本体平移、钉换位它都自己跟上，不需要任何“搬运”代码。
      var qRel = c2PointAt(tg.P, tg.E, st.c2Rel.k, st.c2Rel.ang);
      if (qRel) st.c2Abs = { x: qRel.x, y: qRel.y };
    } else if (sol.pin.C2) {
      setC2(sol.pin.C2);
    }
  }
  return sol;
}
/** 吸在参考上：把手柄方向转到切线（长度保持），手柄落在文档坐标里不再动 */
function alignC2(tan) {
  if (st.pinMode !== 'tag' || !tan || !st.pin) return;
  var tg = TMP.sol && TMP.sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  var k = st.c2 && isFinite(st.c2.k) ? st.c2.k : 1 / 3;
  var base = c2Arm0(st.pin);
  var ang = c2AngleTo(base, tg.E, -tan.x, -tan.y);
  var p = c2PointAt(base, tg.E, k, ang);
  if (p) { setC2(c2Doc(p)); st.c2 = { k: k, ang: ang }; st.c2Rel = { k: k, ang: ang }; }
}
/** 没有切线（尖角/中心）时按弦方向放，绝不沿用旧值 */
function alignC2Chord() {
  if (st.pinMode !== 'tag' || !st.pin) return;
  var tg = TMP.sol && TMP.sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  var k = st.c2 && isFinite(st.c2.k) ? st.c2.k : 1 / 3;
  var p = c2PointAt(c2Arm0(st.pin), tg.E, k, 0);
  if (p) { setC2(c2Doc(p)); st.c2 = { k: k, ang: 0 }; st.c2Rel = { k: k, ang: 0 }; }
}
/** 双击重合点：长度复位到 d/3，方向取当前切线 */
function resetC2() {
  if (!st.pin) return;
  var tg = TMP.sol && TMP.sol.pin;
  if (!tg || tg.mode !== 'tag' || !tg.d) return;
  var base = c2Arm0(st.pin);
  var ang = tg.tanE ? c2AngleTo(base, tg.E, -tg.tanE.x, -tg.tanE.y) : 0;
  var p = c2PointAt(base, tg.E, 1 / 3, ang);
  if (p) { setC2(c2Doc(p)); st.c2 = { k: 1 / 3, ang: ang }; st.c2Rel = { k: 1 / 3, ang: ang }; }
  toast('手柄长度已复位成 1/3');
  syncUI(); draw();
}
/** 用户落钉：先吸参考，再落坐标 */
function setPinAt(P) {
  if (!P) return;
  st.pendingPin = null;
  var sn = snapPt(P);
  if (sn) {
    P = { x: sn.x, y: sn.y };
    if (st.pinKind !== 'abs') { st.pinKind = 'abs'; savePinKind(); toast('已吸到参考' + sn.kind + '，这颗钉从此钉死'); }
  }
  // 多钉：光标在文档坐标里，钉数据存在臂 0 坐标系，非臂 0 要先反变换
  var nP = Math.max(1, Math.round(st.arms || 1));
  // 0.5.25：st.pin 一律存臂 0 坐标系（相对、绝对都一样），这样 saveActivePin 里
  // 那次 armPoint 写回才是对的。原来绝对钉跳过这一步，拖第 2/3 颗时落点差整整一个
  // 臂转角（实测 120°），连带手柄的基准也歪 —— 和「手柄跳变」是同一处。
  if (nP > 1 && st.pinIdx > 0 && st.center && st.pins && st.pins.length > 1) {
    P = invArmPoint(P, st.pinIdx, nP, { thetaV: st.thetaV });
  }
  if (!st.center || !st.rEnd) { st.pin = { x: P.x, y: P.y }; return; }
  if (st.pinKind === 'rel') {
    var q = pinToRel(P);
    if (q) st.pinRel = q;
  }
  st.pin = { x: P.x, y: P.y };
  st.lastSnap = sn ? { x: sn.x, y: sn.y, kind: sn.kind } : null;
  if (sn) { if (sn.tangent) alignC2(sn.tangent); else alignC2Chord(); }
}
function setPinKind(k) {
  if (k === st.pinKind) return;
  if (k === 'abs') {
    syncPin();                       // 把当前投影冻成坐标
    // 顺序坑：syncPin 在 st.pinKind 还没切换时走的是相对分支，p.pinAbs 留着上一次的旧坐标，
    // 于是求解继续用旧值，一按「绝对」钉就跳回旧位置。这里补一次显式写回。
    // 0.5.23：对称组在数据上是「多条臂指向同一个对象」，不拆开的话给其中一颗切成绝对
    // 会把整组都改成绝对（用户看到的「三行里只能有一个绝对」就是这个）。
    if (st.multi && Array.isArray(st.pins) && st.pins.length) {
      var self0 = st.pins[st.pinIdx];
      for (var ii = 0; ii < st.pins.length; ii++) {
        if (ii !== st.pinIdx && st.pins[ii] === self0) {
          var cc = clonePin(self0); cc.linked = true; cc.kind = 'rel';
          // 0.5.26：拆组时立刻按第 ii 条臂把手柄锚点转到位，别等第一次画出来再冻
          if (cc.c2Abs && st.center) {
            cc.c2Abs = armPoint(cc.c2Abs, ii, Math.max(1, Math.round(st.arms || 1)), { thetaV: st.thetaV });
          }
          st.pins[ii] = cc;
        }
      }
    }
    if (st.multi && st.pin && st.pins && st.pins[st.pinIdx]) {
      var nA1 = Math.max(1, Math.round(st.arms || 1));
      st.pins[st.pinIdx].pinAbs = st.center ? armPoint(st.pin, st.pinIdx, nA1, { thetaV: st.thetaV })
                                            : { x: st.pin.x, y: st.pin.y };
      // 绝对钉不可能还在对称组里：切成绝对 = 这颗自己接管（圆点跟着亮）
      st.pins[st.pinIdx].linked = false;
    }
    // 0.5.22：先按新钉位把这一帧重解一次，再读 C2。
    // 不做这一步的话，下面 setC2 拿到的是切换前那一帧的 P/E，c2Off 按旧基准算，
    // 手柄就会相对钉整体平移一截 —— 用户报的「第一次换到绝对钉手柄跳变」。
    // 0.5.30：手柄不跟解算结果走。切绝对的那一刻，手柄该停在你刚才把它放在的地方；
    // 之前这里是「重解一次再从 sol 读回 C2」，而 sol 的输入可能已经是转过一个臂角的值，
    // 回读一次就把那一圈写回锚点 —— 每点一次「绝对」多转 120°，三次一循环。
    var keepC2 = st.c2Abs ? { x: st.c2Abs.x, y: st.c2Abs.y } : null;
    draw();
    if (keepC2) {
      st.c2Abs = keepC2;
      draw();
    } else {
      var tgA = TMP.sol && TMP.sol.pin;
      if (tgA && tgA.mode === 'tag' && tgA.C2) setC2(tgA.C2);
    }
    // 0.5.23：这里**不能**再调 isolateAbsPins()。它会把当前这颗钉克隆给所有臂，
    // 于是「刚切成绝对的那颗」覆盖掉其它臂，第二颗再切成绝对时第一颗被还原成相对——
    // 表现就是「三行里只能有一个绝对」。钉的性质是每颗自己的，只写自己那颗。
    st.pinKind = 'abs';
  } else {
    var tgR = TMP.sol && TMP.sol.pin;
    if (tgR && tgR.mode === 'tag' && tgR.d > 1e-9 && st.c2Abs) {
      var rx = st.c2Abs.x - tgR.P.x, ry = st.c2Abs.y - tgR.P.y;
      var rl = Math.hypot(rx, ry);
      st.c2Rel = { k: rl / tgR.d, ang: rl < 1e-9 ? 0 : c2AngleTo(tgR.P, tgR.E, rx / rl, ry / rl) };
    }
    var P = st.pin;                  // 此刻仍是绝对坐标主数据
    st.pinKind = 'rel';
    if (P) st.pinRel = pinToRel(P);
    // 0.5.26：多钉形态下「回相对」只该影响这一颗。relinkPins() 会把所有臂并回同一个对象，
    // 等于把其它臂已经设好的绝对钉一起抹掉（表现：切到任一相对钉，别的绝对钉全回去了）。
    if (!st.multi) relinkPins();     // 0.5.12：单钉时回相对 = 回到对称组
    syncPin();
  }
  // 0.5.20：性质下沉到每颗钉，切换后写回当前那颗
  if (st.pins && st.pins[st.pinIdx]) st.pins[st.pinIdx].kind = st.pinKind;
  savePinKind(); syncUI(); draw();
}

// ------------------------------------------------------------------ 参数 → 选项
function pinRatio() {
  // 末端脱轨：钉就是画布上的一个点，形状参数全不动
  if (st.pinMode !== 'tag' || !st.pin) return null;
  st.c2 = { k: st.c2Rel.k, ang: st.c2Rel.ang };
  return { mode: 'tag', x: st.pin.x, y: st.pin.y, cutFrac: st.cutFrac || 0.2,
           c2: st.c2, c2Abs: c2OffAbs() || st.c2Abs };
}
/** 每条臂一份钉输入（臂 0 坐标系）。绝对钉先反变换回臂 0。 */
function pinsForSolve() {
  ensurePins();
  var n = Math.max(1, Math.round(st.arms || 1)), out = [];
  for (var k = 0; k < n; k++) {
    var p = st.pins[k] || st.pins[0];
    if (!p) { out.push(null); continue; }
    var base = null;
    if (st.pinKind === 'abs' && p.pinAbs) base = invArmPoint(p.pinAbs, k, n);
    if (!base) base = pinFromRel(p.rel);
    if (!base) { out.push(null); continue; }
    var c2 = p.c2Rel ? { k: p.c2Rel.k, ang: p.c2Rel.ang } : { k: 1 / 3, ang: 0 };
    var c2A = p.c2Off ? { x: base.x + p.c2Off.dx, y: base.y + p.c2Off.dy } : null;
    out.push({ mode: 'tag', x: base.x, y: base.y,
               cutFrac: p.cutFrac == null ? 0.2 : p.cutFrac, c2: c2, c2Abs: c2A });
  }
  return out;
}
function makeOpt() {
  if (!st.center) return null;
  var rEnd = st.rEnd, thetaV = st.thetaV;
  if (!rEnd || rEnd < 0.5) return null;
  var pins = (st.multi && st.pinMode === 'tag') ? pinsForSolve() : null;
  var idx = (pins && st.pinIdx < pins.length) ? st.pinIdx : 0;
  return {
    family: st.family, cx: st.center.x, cy: st.center.y,
    rEnd: rEnd, thetaV: thetaV, turns: st.turns, growth: st.growth,
    ccw: st.ccw, density: st.density, arms: st.arms, mirror: st.mirror,
    pin: pins ? pins[idx] : pinRatio(), pins: pins, pinIdx: idx
  };
}

// ------------------------------------------------------------------ 绘制
var TMP = { sol: null, arms: null, opt: null };
function draw() {
  try { return draw$.apply(this, arguments); }
  catch (e) { showFatal('draw 出错：' + briefErr(e)); }
}
function draw$() {
  var c = $('cv'), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, view.w, view.h);

  // 参考选区：暗灰细线 + 锚点小点，画在螺旋下面，保证「螺旋亮、参考暗」
  if (st.ref && st.refOn) drawRef(ctx);

  syncPin();
  var o = makeOpt();
  TMP.opt = o;
  $('stage-hint').hidden = !!o;

  if (!o) {
    if (st.center) {
      var cc = d2s(st.center.x, st.center.y);
      cross(ctx, cc.x, cc.y, 9, '#e06c75');
    }
    updateAnchorLabel(null);
    paintPin(o);
    refreshApply();
    return;
  }

  var sol;
  try { sol = S.solve(o); sol = c2AfterSolve(o, sol); } catch (e) { console.error(e); return; }
  var arms = S.buildArms(sol, o);
  TMP.sol = sol; TMP.arms = arms;
  // 0.5.26：绝对钉第一次画出来时，把它这一刻的手柄锚点冻进自己的数据。
  // 不冻的话手柄是每帧从别处推出来的，切走再切回就落到另一个位置 —— 这就是「手柄跳变」。
  if (st.multi && st.pinMode === 'tag' && st.center && st.pins && st.pins[st.pinIdx]) {
    var fp = st.pins[st.pinIdx];
    // 0.5.26：不再按性质分。手柄锚点是「每颗钉各存一份」的主数据，
    // 谁第一次被画出来就冻谁 —— 之后切来切去只是读它，不会再重算。
    if (!fp.c2Abs && sol.pin && sol.pin.C2 && sol.pin.mode === 'tag') {
      fp.c2Abs = armPoint(sol.pin.C2, st.pinIdx, Math.max(1, Math.round(st.arms || 1)), { thetaV: st.thetaV });
      fp.c2Off = null;
    }
  }
  buildShell(arms, o);

  // 拖拽方向辅助线
  var s0 = d2s(o.cx, o.cy), s1 = d2s(o.cx + o.rEnd * Math.cos(o.thetaV), o.cy + o.rEnd * Math.sin(o.thetaV));
  ctx.save();
  ctx.setLineDash([4, 4]); ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
  ctx.restore();

  // 曲线
  ctx.lineWidth = 1.6; ctx.strokeStyle = '#3f8cff'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  arms.forEach(function (arm) {
    ctx.beginPath();
    var q = d2s(arm[0].x, arm[0].y);
    ctx.moveTo(q.x, q.y);
    for (var i = 1; i < arm.length; i++) {
      var a = arm[i - 1], b = arm[i];
      var c1 = d2s(a.x + a.outX, a.y + a.outY), c2 = d2s(b.x + b.inX, b.y + b.inY), e = d2s(b.x, b.y);
      ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, e.x, e.y);
    }
    ctx.stroke();
  });

  // 锚点
  ctx.fillStyle = '#ffb454';
  arms.forEach(function (arm) {
    arm.forEach(function (a) {
      var q = d2s(a.x, a.y);
      ctx.beginPath(); ctx.arc(q.x, q.y, 1.6, 0, TAU); ctx.fill();
    });
  });

  // 圆心与外端抓手
  paintHandles(o);
  // 参考的中心候选画在螺旋之上，否则被蓝线压住等于看不见
  if (st.ref && st.refOn) drawRefMarks(ctx);

  updateAnchorLabel(sol);
  syncDerived();
  paintPin(o);
  refreshApply();
}
/** 只刷新「由解算出/由几何派生」的显示，不动用户正在输入的框 */
function syncDerived() {
  // 三种钉模式撤到只剩「末端脱轨」，形状参数不再由钉反解，派生显示只剩放大率
  if (st.family === 'log') { $('in-growth').value = num(st.growth, 3); }
}
function cross(ctx, x, y, r, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
  ctx.stroke();
}
/* ---------------------------------------------------------------- 自动选脱钉点（0.5.2）
   判据不是「尾巴离螺线多远」，而是「尾巴绕了多少」：沿三次贝塞尔采样 16 段，
   把相邻段方向角的变化取绝对值累加，就是总转向角。
   长绕行和贴着钉正下方的急钩，这两个丑东西的转向都大——一个数同时枪毙，
   而「最小间距 / 离当前最近」这类规则恰好会主动选中它们。
   扫描顺序 = 从切得最少往多切走，取第一个达标的 → 天然满足「达标里保留最多螺线」。 */

/** 尾巴的总转向角（度） */
/**
 * 尾巴的「顺滑度」：EMV = ∫(dκ/ds)² ds，再乘 L³ 把尺度除掉。
 *
 * 为什么必须归一化：曲线整体缩小 s 倍时 κ→κ/s、ds→s·ds，于是
 * ∫(dκ/ds)²ds → (1/s³)·原值。不除掉的话，越短的尾巴分数越低，
 * 判据会永远选中区间最短的一头（0.5.2 用「转向最小」时就栽在这上面，
 * 最优点永远落在扫描下界 2%）。
 *
 * 返回：emv（归一化曲率变化，越小越顺）、e2（归一化弯曲能量，仅参考）、L（弦长）
 */
function tailEnergy(tg) {
  var N = 48, px = 0, py = 0, pvx = 0, pvy = 0, pk = null, first = true;
  var len = 0, e2 = 0, emv = 0;
  for (var i = 0; i <= N; i++) {
    var t = i / N, u = 1 - t;
    var x = u * u * u * tg.E.x + 3 * u * u * t * tg.C1.x + 3 * u * t * t * tg.C2.x + t * t * t * tg.P.x;
    var y = u * u * u * tg.E.y + 3 * u * u * t * tg.C1.y + 3 * u * t * t * tg.C2.y + t * t * t * tg.P.y;
    var dx = 3 * u * u * (tg.C1.x - tg.E.x) + 6 * u * t * (tg.C2.x - tg.C1.x) + 3 * t * t * (tg.P.x - tg.C2.x);
    var dy = 3 * u * u * (tg.C1.y - tg.E.y) + 6 * u * t * (tg.C2.y - tg.C1.y) + 3 * t * t * (tg.P.y - tg.C2.y);
    var ax = 6 * u * (tg.C2.x - 2 * tg.C1.x + tg.E.x) + 6 * t * (tg.P.x - 2 * tg.C2.x + tg.C1.x);
    var ay = 6 * u * (tg.C2.y - 2 * tg.C1.y + tg.E.y) + 6 * t * (tg.P.y - 2 * tg.C2.y + tg.C1.y);
    var sp = Math.sqrt(dx * dx + dy * dy) || 1e-9;
    var k = (dx * ay - dy * ax) / (sp * sp * sp);
    if (!first) {
      var ds = Math.sqrt((x - px) * (x - px) + (y - py) * (y - py));
      len += ds;
      e2 += k * k * ds;
      if (pk !== null && ds > 1e-9) { var dk = (k - pk) / ds; emv += dk * dk * ds; }
    }
    px = x; py = y; pvx = dx; pvy = dy; pk = k; first = false;
  }
  var L = Math.sqrt((tg.P.x - tg.E.x) * (tg.P.x - tg.E.x) + (tg.P.y - tg.E.y) * (tg.P.y - tg.E.y)) || 1e-9;
  return { emv: emv * L * L * L, e2: e2 * L, L: L, len: len };
}

function tailTurn(tg) {
  var N = 16, px = 0, py = 0, pang = null, sum = 0;
  for (var i = 0; i <= N; i++) {
    var t = i / N, u = 1 - t;
    var x = u * u * u * tg.E.x + 3 * u * u * t * tg.C1.x + 3 * u * t * t * tg.C2.x + t * t * t * tg.P.x;
    var y = u * u * u * tg.E.y + 3 * u * u * t * tg.C1.y + 3 * u * t * t * tg.C2.y + t * t * t * tg.P.y;
    if (i > 0) {
      var dx = x - px, dy = y - py;
      if (Math.hypot(dx, dy) > 1e-9) {
        var an = Math.atan2(dy, dx);
        if (pang !== null) {
          var dd = an - pang;
          while (dd > Math.PI) dd -= TAU;
          while (dd < -Math.PI) dd += TAU;
          sum += Math.abs(dd);
        }
        pang = an;
      }
    }
    px = x; py = y;
  }
  return sum * 180 / Math.PI;
}

/** 扫一遍脱钉点：返回 { ok, cf, turn, minTurn, minCf, rows }，不改任何状态 */
function cutScan() {
  var o = makeOpt();
  if (!o) return { ok: false, why: 'no-spiral' };
  // 0.5.5 起「合并态」的 makeOpt() 只给 o.pin、不给 o.pins（pins 是 null），
  // 所以这里不能再拿 !o.pins 当「没钉」——真实面板里那颗钉一直在。
  var useList = !!(o.pins && o.pins.length);
  var idx = o.pinIdx || 0, base = useList ? o.pins[idx] : o.pin;
  if (!base) return { ok: false, why: 'no-pin' };
  var cfMin = 0.005, cfMax = 0.50, N = 48;
  var rows = [], best = null;
  // 0.5.10：把「你此刻的手柄」原样带进每个候选（c2Abs 是文档坐标，不随脱钉点变），
  // 于是评估的是「用你这根手柄，哪个脱钉点最顺」，选完也不会去改它。
  var keepC2 = c2OffAbs();
  for (var i = 0; i <= N; i++) {
    var cf = cfMin + (cfMax - cfMin) * i / N;
    var o2 = makeOpt();
    if (!o2) break;   // 合并态没有 o2.pins，不能拿它当退出条件（那会一扫都不扫）
    var cand = { mode: 'tag', x: base.x, y: base.y, cutFrac: cf };
    if (keepC2) cand.c2Abs = { x: keepC2.x, y: keepC2.y };
    else cand.c2 = { k: 1 / 3, ang: 0 };
    o2.pinIdx = idx;
    o2.pin = cand;
    if (o2.pins && o2.pins.length) o2.pins[idx] = cand;
    var s2 = null;
    try { s2 = S.solve(o2); } catch (e) { continue; }
    var tg = (s2.pins && s2.pins[idx]) || s2.pin;
    if (!tg || tg.mode !== 'tag' || !tg.C1 || !tg.C2) continue;
    var en = tailEnergy(tg);
    rows.push({ cf: Math.round(cf * 1e4) / 1e4,
                emv: en.emv, e2: en.e2, L: en.L,
                turn: Math.round(tailTurn(tg) * 100) / 100 });
  }
  if (!rows.length) return { ok: false, why: 'no-sol', rows: rows, idx: idx };
  // 取曲率变化最小；平局（核在末端钳过 cutFrac，2%–14% 常常是同一条曲线）
  // 时取离当前脱钉点最近的，避免同样的形状被选到区间另一头。
  var minE = Infinity;
  for (var k2 = 0; k2 < rows.length; k2++) if (rows[k2].emv < minE) minE = rows[k2].emv;
  var tied = rows.filter(function (r) { return r.emv <= minE * (1 + 1e-6) + 1e-12; });
  var cur = st.cutFrac || 0.2;
  tied.sort(function (a, b) { return Math.abs(a.cf - cur) - Math.abs(b.cf - cur); });
  best = tied[0];
  return { ok: true, cf: best.cf, emv: best.emv, e2: best.e2, L: best.L,
           turn: best.turn, minEmv: minE, rows: rows, idx: idx };
}

/** 按钮：按一次修一次；没有达标解就报失败，不勉强给一个绕圈的 */
function autoCut() {
  var r = cutScan();
  if (r.why === 'no-spiral') { toast('先画出螺线'); return r; }
  if (r.why === 'no-pin') { toast('先双击画布召唤钉'); return r; }
  if (!r.ok) {
    toast('这个情况下算不出脱钉点，先把螺线画出来或召唤钉', 3600);
    return r;
  }
  // 只改脱钉点。手柄（c2Off / c2Abs）一个字都不动 —— 判据是「用你这根手柄，哪里最顺」。
  st.cutFrac = r.cf;
  saveActivePin();
  syncPin();
  draw();
  toast('脱钉点 ' + (Math.round(r.cf * 1000) / 10) + '% · 曲率变化 ' + r.emv.toExponential(2) +
        '（越小越顺，共试 ' + r.rows.length + ' 处）· 手柄没动', 4000);
  return r;
}

/* ---------------- 0.5.3 多钉：初始对称 + 长按拆开 + 单行滑动条 ---------------- */
var HOLD_MS = 300;
/** 底部那一行「最后操作」：键盘 + 鼠标都写进来，鼠标插件的验收全靠它 */
function trace(msg) { var el = $('lastkey'); if (el) el.textContent = '最后操作：' + msg; }
var holdTimer = null, holdPress = null;

/** 这颗钉是否还在对称组里（共用同一个对象） */
function pinLinked(k) {
  var p = st.pins && st.pins[k];
  return !!(p && p.linked);
}
/** 长按 = 拆开这颗钉（复制私有副本）/ 再长按 = 装回对称组 */
function togglePinLink(k) {
  var n = Math.max(1, Math.round(st.arms || 1));
  // 第一次长按 = 进入多钉：就地克隆成 n 份（视觉不跳），只拆开被按的那一颗，其余仍在对称组
  if (!st.multi) {
    st.pinIdx = (k >= 0 && k < n) ? k : 0;
    ensurePins();
    st.pins[st.pinIdx] = clonePin(st.pins[0]);
    st.pins[st.pinIdx].linked = false;
    st.multi = true;
    loadActivePin(); syncPin(); syncUI(); draw();
    toast('\u7b2c ' + (st.pinIdx + 1) + ' \u9897\u9489\u5df2\u72ec\u7acb\uff0c\u4ece\u73b0\u5728\u8d77\u53ea\u52a8\u5b83\u81ea\u5df1', 3200);
    return false;
  }
  ensurePins();
  if (!(k >= 0 && k < n) || !st.pins[k]) return null;
  var p = st.pins[k], nowLinked;
  if (p.linked) {
    st.pins[k] = clonePin(p);
    st.pins[k].linked = false;
    if (k === st.pinIdx) saveActivePin();
    nowLinked = false;
  } else {
    var master = null;
    for (var i = 0; i < st.pins.length; i++) {
      if (i !== k && st.pins[i] && st.pins[i].linked) { master = st.pins[i]; break; }
    }
    if (master) { st.pins[k] = master; if (k === st.pinIdx) loadActivePin(); }
    else { p.linked = true; }   // 全拆光了，就让自己当新的对称组
    nowLinked = true;
  }
  syncPin(); syncUI(); draw();
  toast(nowLinked ? ('第 ' + (k + 1) + ' 颗钉已装回对称组')
                  : ('第 ' + (k + 1) + ' 颗钉已拆开，从现在起只动它自己'), 3200);
  return nowLinked;
}
function clearHoldTimer() { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } }
function clearHold(why) {
  if (holdPress) trace('长按取消' + (why ? '：' + why : ''));
  clearHoldTimer(); holdPress = null;
}
function startHold() {
  clearHoldTimer();
  holdTimer = setTimeout(function () {
    holdTimer = null;
    if (!holdPress) return;
    var k = holdPress.k, add = !!holdPress.add;
    trace('长按触发 → ' + (add ? '进调节态 + ' : '') + '拆钉 #' + k);
    holdPress = null;
    dragGrip = null; st.grip = null;
    // 非调节态长按：先进调节态，再拆钉，一步完成
    if (add && !st.adjust) enterAdjust();
    togglePinLink(k);
    // 鼠标此刻还按着：清干净，免得松手前的移动落进调节态的抓手分支
    drag = null; dragGrip = null; st.pick = null; st.grip = null;
    draw();
  }, HOLD_MS);
}
var PIN_CN = ['\u2460', '\u2461', '\u2462', '\u2463', '\u2464', '\u2465', '\u2466', '\u2467'];
/** 臂的单行滑动条：点它切臂，长按画布上的钉拆开 */
function refreshPinList() {
  var box = $('pin-list'), row = $('row-pinlist');
  if (!box || !row) return;
  var n = Math.max(1, Math.round(st.arms || 1));
  var show = st.multi && st.pinMode === 'tag' && !!st.pin && n > 1;
  row.hidden = !show;
  if (!show) return;
  var sig = n + '|' + st.pinIdx, k;
  for (k = 0; k < n; k++) sig += (pinLinked(k) ? 'L' : 'I') + (st.pins[k] && st.pins[k].kind === 'abs' ? 'A' : 'R');
  if (box.getAttribute('data-sig') === sig) return;
  box.setAttribute('data-sig', sig);
  box.innerHTML = '';
  // 0.5.20：一行 = 开关 + 臂号 + 相对/绝对。不再写「对称 / 独立 / 尾巴 20%」这类说明文字。
  for (var j = 0; j < n; j++) {
    var r = document.createElement('div');
    // 注意：圆点只表示"这颗钉被激活（独立于对称组）"，不表示"当前选中的是哪颗"。
    // 之前把 on=当前臂 塞进圆点样式，看起来像"我在点第 1 颗"，用户 2026-12-12 纠正过。
    r.className = 'prow' + (j === st.pinIdx ? ' cur' : '') + (pinLinked(j) ? ' off' : '');
    r.setAttribute('data-k', j);
    var kd = (st.pins[j] && st.pins[j].kind === 'abs') ? 'abs' : 'rel';
    r.innerHTML = '<button class="psw"></button>' +
      '<span class="pnum">' + (PIN_CN[j] || (j + 1)) + '</span>' +
      '<div class="pkind">' +
        '<button data-v="rel"' + (kd === 'rel' ? ' class="on"' : '') + '>\u76f8\u5bf9</button>' +
        '<button data-v="abs"' + (kd === 'abs' ? ' class="on"' : '') + '>\u7edd\u5bf9</button>' +
      '</div>';
    box.appendChild(r);
  }
}

function paintPin(o) {
  refreshPinList();
  var kindRow = $('row-pinkind');
  if (kindRow) kindRow.hidden = !(st.pinMode === 'tag' && st.adjust);
  // 0.5.16：0.5.15 删「钉 · 相对/绝对 · 尾巴 x%」那行时，把这两句一起带走了，
  // 结果「自动选点」整行永远 hidden —— 用户报「自动选点没了」。
  var acRow = $('row-autocut');
  if (acRow) acRow.hidden = !(st.pinMode === 'tag' && st.pin);
  if (!st.pin) return;
  var ctx = $('cv').getContext('2d');
  // 每条臂画自己那份钉（多钉）；当前调节的那条更亮更大，8 色区分臂号
  var n = st.multi ? Math.max(1, Math.round(st.arms || 1)) : 1;
  for (var k = 0; k < n; k++) {
    var pt = pinDocPt(k);
    if (!pt) continue;
    var q = d2s(pt.x, pt.y);
    var act = st.multi ? (k === st.pinIdx) : true;
    var col = PINCOL[k % PINCOL.length];
    ctx.save();
    ctx.globalAlpha = act ? 1 : 0.5;
    ctx.strokeStyle = col; ctx.fillStyle = col;
    ctx.lineWidth = act ? 1.8 : 1.2;
    if (st.pinKind === 'rel') {
      // 相对钉：实心菱形，跟着螺线走
      var rr = act ? 5.5 : 4.2;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - rr); ctx.lineTo(q.x + rr, q.y);
      ctx.lineTo(q.x, q.y + rr); ctx.lineTo(q.x - rr, q.y);
      ctx.closePath(); ctx.fill();
    } else {
      // 绝对钉：空心钉头 + 十字，钉在文档坐标上
      cross(ctx, q.x, q.y, act ? 7 : 5, col);
      ctx.beginPath(); ctx.arc(q.x, q.y, act ? 4.5 : 3, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
  paintAids(ctx);
  paintTagGrips(ctx, o);
}

/** 拖动中的辅助线：吸附目标环 + 手柄的一维导轨 */
function paintAids(ctx) {
  ctx.save();
  if (st.lastSnap) {
    var q = d2s(st.lastSnap.x, st.lastSnap.y);
    ctx.beginPath(); ctx.arc(q.x, q.y, 7.5, 0, TAU);
    ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 1.6; ctx.stroke();
    // 吸附类别：锚 / 中心 / 曲线
    var lbl = st.lastSnap.kind === '锚点' ? '锚'
      : (st.lastSnap.kind === '中心' ? '中心' : (st.lastSnap.kind === '圆心' ? '圆心' : '曲线'));
    ctx.font = '10px "Segoe UI","Microsoft YaHei UI"';
    ctx.fillStyle = 'rgba(255,180,84,.95)';
    ctx.fillText(lbl, q.x + 10, q.y - 6);
  }
  ctx.restore();
}
/** 末端脱轨的抓手：切点 E、两个手柄、钉子本身。只在主臂上画（其余臂跟着转）。 */
function paintTagGrips(ctx, o) {
  if (st.pinMode !== 'tag' || !TMP.sol || !TMP.sol.pin || TMP.sol.pin.mode !== 'tag') return;
  // 非调节态不画抓手：绝对钉的 P 是钉死的，但尾巴每天重解，C2 会跟着本体跑，
  // 看上去像「钉子的手柄在乱动」（2026-12-10 实测）。钉本身由 paintPin 画。
  if (!st.adjust) return;
  var tg = TMP.sol.pin;
  // 抓手点解在臂 0 坐标系里，当前臂不是臂 0 时先变换过去
  var nA = Math.max(1, Math.round(st.arms || 1));
  var wq = function (q) {
    var w = armPoint(q, st.pinIdx, nA, { thetaV: st.thetaV });
    return d2s(w.x, w.y);
  };
  var E = wq(tg.E), C2 = wq(tg.C2), P = wq(tg.P);
  // 0.5.20：多钉时把其余各臂的脱轨点也画成小环（半透明、可点，点它切过去）。
  // 它们不是抓手（不能直接拖），只是「这条臂的脱轨点在这儿」的可见目标。
  if (st.multi && nA > 1) {
    for (var ka = 0; ka < nA; ka++) {
      if (ka === st.pinIdx) continue;
      var wa = armPoint(tg.E, ka, nA, { thetaV: st.thetaV });
      var qa = d2s(wa.x, wa.y);
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = PINCOL[ka % PINCOL.length];
      ctx.beginPath(); ctx.arc(qa.x, qa.y, 4, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }
  var on = st.adjust;
  ctx.save();
  // 切点端的 G1 只看一眼：一小段切线刻度（手柄本身不可调，不画抓手）
  var tanS = wq({ x: tg.E.x + tg.tanE.x * (tg.d / 3), y: tg.E.y + tg.tanE.y * (tg.d / 3) });
  ctx.lineWidth = 1;
  ctx.strokeStyle = on ? 'rgba(126,231,135,.9)' : 'rgba(126,231,135,.4)';
  ctx.beginPath(); ctx.moveTo(E.x, E.y); ctx.lineTo(tanS.x, tanS.y); ctx.stroke();
  // 钉子端手柄：可拖
  ctx.setLineDash(on ? [] : [3, 3]);
  ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(C2.x, C2.y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.rect(C2.x - 4.5, C2.y - 4.5, 9, 9);
  ctx.fillStyle = on ? 'rgba(126,231,135,.25)' : 'rgba(126,231,135,.12)';
  ctx.fill();
  ctx.strokeStyle = on ? '#7ee787' : 'rgba(126,231,135,.7)';
  ctx.lineWidth = on ? 1.5 : 1;
  ctx.stroke();
  // 切点：蓝环 + 白心（可拖，沿螺线滑动改切断比例）
  ctx.beginPath(); ctx.arc(E.x, E.y, 5, 0, TAU);
  ctx.strokeStyle = on ? '#3f8cff' : 'rgba(63,140,255,.6)';
  ctx.lineWidth = on ? 2 : 1.2;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(E.x, E.y, 1.6, 0, TAU);
  ctx.fillStyle = '#fff'; ctx.fill();
  ctx.restore();
}
function updateAnchorLabel(sol) {
  // 0.5.18：「锚点密度」整行已删，这条只留给离线断言/调试用，页面里没有对应元素
  var el = $('lb-anchors');
  if (!el) return;
  if (!sol) { el.textContent = '—'; return; }
  var n = S.anchorCount(sol, TMP.opt);
  var total = n.total;
  el.textContent = n.perArm + '/臂 · 共 ' + total;
  el.style.color = total > 2000 ? '#ffb454' : '';
}
function refreshApply() {
  var ok = hostOK && !!st.center && !!TMP.opt;
  $('btn-apply').disabled = !ok;
  $('btn-apply').title = hostOK ? (st.center ? '' : '先在预览上定圆心') : '未连接 Illustrator';
}

// ------------------------------------------------------------------ 交互：预览取点
var drag = null;
// ------------------------------------------------------------------ 调节态：抓手
var dragGrip = null;
function gripPts() {
  var tg = TMP.sol && TMP.sol.pin;
  if (!tg || tg.mode !== 'tag') return null;
  return { e: tg.E, c1: tg.C1, c2: tg.C2, p: tg.P, tan: tg.tanE, d: tg.d };
}
function hitTagGrip(dDoc) {
  var g = gripPts(); if (!g) return null;
  var nA = Math.max(1, Math.round(st.arms || 1));
  var d = (st.pinIdx > 0 && st.center) ? invArmPoint(dDoc, st.pinIdx, nA, { thetaV: st.thetaV }) : dDoc;
  var tol = 9 / ((view.scale || 1) * (view.zoom || 1));   // 以前漏乘 zoom，面板缩放越小越难按中
  var order = [['p', g.p], ['c2', g.c2], ['e', g.e]];
  for (var i = 0; i < order.length; i++) {
    var q = order[i][1];
    if (Math.hypot(d.x - q.x, d.y - q.y) <= tol) return order[i][0];
  }
  return null;
}
function applyGrip(dDoc) {
  var g = gripPts();
  // 抓手点都解在臂 0 坐标系里，光标先变换过去（当前臂是 0 时就是它自己）
  var nA = Math.max(1, Math.round(st.arms || 1));
  var d = (st.pinIdx > 0 && st.center) ? invArmPoint(dDoc, st.pinIdx, nA, { thetaV: st.thetaV }) : dDoc;
  if (st.grip === 'p' || !g) { setPinAt(dDoc); }
  else if (st.grip === 'e') {
    // 沿螺线找最近点 → 反推「切断多少弧长」
    // 0.1.23：只在本段邻域里找（±15% 弧长）。整条搜索会让 E 在末端与内圈贴近处
    // 直接翻到另一圈上（实测：拖到头会跳到另一端）。
    var sol = TMP.sol, o = makeOpt();
    if (!sol || !o) return;
    var pt = S.pointFn(sol, o), best = 0, bd = Infinity;
    var th0 = (sol.pin && sol.pin.cutTheta) ? sol.pin.cutTheta : sol.thetaEnd * 0.8;
    var win = sol.thetaEnd * 0.15;
    var lo = Math.max(sol.thetaEnd * 0.06, th0 - win), hi = Math.min(sol.thetaEnd, th0 + win);
    for (var i = 0; i <= 80; i++) {
      var th = lo + (hi - lo) * i / 80;
      var q = pt(th);
      var dd = Math.hypot(q.x - d.x, q.y - d.y);
      if (dd < bd) { bd = dd; best = th; }
    }
    st.cutFrac = S.cutFracAtTheta(sol, best);
    st.pin = { x: st.pin.x, y: st.pin.y };
  } else if (st.grip === 'c2') {
    // 钉子端手柄 = 一维约束：每帧把光标投影到「当前轴」上（轴随手柄方向走）。
    // 光标离轴的横向距离超过 LOCK_TOL 个屏幕像素才自由；一回到带内立刻回锁。
    // 投影参数允许为负 —— 于是穿轴就是翻到另一边，不再需要「解锁」这个动作。
    // 按住 Ctrl = 临时自由。切点端恒为 G1，不给调。
    var tgL = TMP.sol && TMP.sol.pin;
    // 轴在本次拖拽的第一次移动时捕获，之后整段不变 —— 不然轴跟着光标走，
    // 横向距离恒为 0，滞后带就形同虚设（实测过这个坑）。
    if (!st.c2Axis) {
      var axu = 0, ayu = 0;
      if (tgL && tgL.mode === 'tag' && tgL.C2) {
        var dxu = tgL.C2.x - g.p.x, dyu = tgL.C2.y - g.p.y, ul = Math.hypot(dxu, dyu);
        if (ul > 1e-9) { axu = dxu / ul; ayu = dyu / ul; }
      }
      if ((!axu && !ayu) && tgL && tgL.tanE) { axu = -tgL.tanE.x; ayu = -tgL.tanE.y; }
      if (axu || ayu) st.c2Axis = { x: axu, y: ayu };
    }
    var ux = st.c2Axis ? st.c2Axis.x : 0, uy = st.c2Axis ? st.c2Axis.y : 0;
    var vx = d.x - g.p.x, vy = d.y - g.p.y;
    if (!st.ctrlNow && (ux || uy)) {
      var along = vx * ux + vy * uy;
      var perpPx = Math.abs(vx * uy - vy * ux) * (view.scale || 1) * (view.zoom || 1);   // 屏幕像素 = 文档单位 × scale × zoom
      if (perpPx <= LOCK_TOL) {
        d = { x: g.p.x + ux * along, y: g.p.y + uy * along };
        vx = d.x - g.p.x; vy = d.y - g.p.y;
      }
    }
    setC2({ x: d.x, y: d.y });
    var len = Math.hypot(vx, vy);
    st.c2 = { k: g.d > 1e-9 ? len / g.d : 1 / 3,
              ang: len < 1e-9 ? 0 : c2AngleTo(g.p, g.e, vx / len, vy / len) };
    st.c2Rel = { k: st.c2.k, ang: st.c2.ang };
  }
  syncUI(); draw();
}

// ------------------------------------------------------------------ 壳：方位角 → 最外层半径
// 判定「点是否在螺线围出的蜗牛壳里」。壳 = 外轮廓以内，圈与圈的缝也算内部（用户 m12482 ①A）。
// 720 格足够：0.5° 一档，在 rEnd=1200pt 时弧长约 10pt，远大于 1px。
var SHELL_N = 720;
var LOCK_TOL = 12;   // 方向锁的滞后带宽（屏幕像素）：离轴超过它就自由，回到带内立刻回锁
var CUT_TURN_MAX = 60;   // 自动选脱钉点：尾巴总转向超过这个度数就算「绕圈」，不给解（度）
var shellR = null, shellMinR = 0;
function buildShell(arms, o) {
  if (!st.center || !st.rEnd || !arms || !arms.length) { shellR = null; return; }
  var cx = o ? o.cx : st.center.x, cy = o ? o.cy : st.center.y;
  var tab = new Float32Array(SHELL_N), minr = Infinity;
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

/** 外端抓手：有钉时一律画在钉上 —— 绝对钉平移本体时，钉与它的抓手一起原地不动 */
function outerPts() {
  var n = Math.max(1, Math.round(st.arms || 1)), out = [];
  for (var k = 0; k < n; k++) {
    var q = pinHandlePt(k);          // 多钉：每条臂各有自己的外端
    if (q) { out.push(q); continue; }
    var b = outerPt();
    if (b) out.push(armPoint({ x: b.x, y: b.y }, k, n, { thetaV: st.thetaV }));
  }
  return out;
}
function outerPt() {
  if (!st.center || !st.rEnd) return null;
  if (st.pinMode === 'tag' && st.pin) return st.pin;
  return { x: st.center.x + st.rEnd * Math.cos(st.thetaV), y: st.center.y + st.rEnd * Math.sin(st.thetaV) };
}
/** 点到所有臂折线的最近距离（文档坐标）：抓曲线任意位置 = 平移整条 */
function distToArms(p) {
  var best = Infinity, arms = TMP.arms || [];
  for (var i = 0; i < arms.length; i++) {
    var arm = arms[i];
    for (var k = 1; k < arm.length; k++) {
      var a = arm[k - 1], b = arm[k];
      var x0 = a.x, y0 = a.y, x1 = a.x + a.outX, y1 = a.y + a.outY;
      var x2 = b.x + b.inX, y2 = b.y + b.inY, x3 = b.x, y3 = b.y;
      var px = x0, py = y0;
      for (var s = 1; s <= 8; s++) {
        var t = s / 8, u = 1 - t;
        var qx = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
        var qy = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
        var vx = qx - px, vy = qy - py, wl = vx * vx + vy * vy;
        var tt = wl < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - px) * vx + (p.y - py) * vy) / wl));
        var ddx = p.x - (px + vx * tt), ddy = p.y - (py + vy * tt);
        var dd = Math.hypot(ddx, ddy);
        if (dd < best) best = dd;
        px = qx; py = qy;
      }
    }
  }
  return best;
}
function enterAdjust() {
  st.adjust = true; st.pick = null;
  $('cv').style.cursor = 'crosshair';
  syncUI(); draw();
}
function exitAdjust() {
  st.adjust = false; st.pick = null; st.grip = null; dragGrip = null;
  $('cv').style.cursor = 'default';
  syncUI(); draw();
}
/** 圆心与外端的抓手：圆心永远在，外端在非调节态给一个落点 */
function paintHandles(o) {
  var ctx = $('cv').getContext('2d');
  var c = d2s(o.cx, o.cy);
  ctx.beginPath(); ctx.arc(c.x, c.y, 4.2, 0, TAU);
  ctx.fillStyle = '#e06c75'; ctx.fill();
  cross(ctx, c.x, c.y, 9, 'rgba(224,108,117,.9)');
  if (st.adjust) return;
  // 有钉：钉本身就是手柄，再画圆环只会两个形状叠在一起
  if (st.pinMode === 'tag' && st.pin) return;
  var pts = outerPts();
  for (var i = 0; i < pts.length; i++) {
    var p = d2s(pts[i].x, pts[i].y);
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, TAU);
    ctx.fillStyle = '#3f8cff'; ctx.fill();
    ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 6.5, 0, TAU); ctx.stroke();
  }
}
function centerHit(d) {
  if (!st.center) return false;
  return Math.hypot(d.x - st.center.x, d.y - st.center.y) * (view.scale || 1) * (view.zoom || 1) <= 11;
}
function onDown(e) {
  // CEP 里键盘事件只在面板有焦点时才到，所以任何一次点击都先把焦点抢回来
  try { window.focus(); } catch (e0) {}
  var r = $('cv').getBoundingClientRect();
  // 中键 / 空格：平移视野，不参与取点
  if (e.button === 1 || spaceDown) {
    drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, px: view.panX || 0, py: view.panY || 0 };
    $('cv').style.cursor = 'grabbing';
    e.preventDefault();
    return;
  }
  if (e.button !== 0) return;
  var d = s2d(e.clientX - r.left, e.clientY - r.top);

  // 双击的第二下不参与拖拽判定（否则 1–2px 抖动会被当成拖动）
  if (e.detail >= 2) { drag = null; dragGrip = null; return; }

  // 调节态：只认三个抓手（P / C2 / E）。点空白 = 无操作。
  // 0.1.19 起取消「点哪儿钉去哪儿」以及 90px / 15px 两个死区：单击空白没有语义，
  // 要换钉位只有「拖 P」与「双击空白召唤」两条路。
  if (st.adjust && st.pinMode !== 'none') {
    // 0.5.11：**先试本臂的抓手**，抓不到才考虑「点的是别的臂的钉」。
    // 反过来的顺序（先 hitAnyPin）会误伤：自动选点把 E 挪到螺线末端后，E 常常
    // 落在某条臂的钉/切点 10px 以内，于是点 E 被当成「点了另一条臂」→ 切臂 →
    // 再用原坐标找抓手必然对不上 → 返回 null → 表现成「脱钉点拖不动」。
    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;
    if (!g) {
      var kPin = st.pinMode === 'tag' ? hitAnyPin(d) : -1;
      if (kPin >= 0 && kPin !== st.pinIdx) { switchPinIdx(kPin); g = st.pinMode === 'tag' ? hitTagGrip(d) : null; }
    }
    if (!g) { drag = null; dragGrip = null; trace('调节态：没点中抓手 → 无操作'); return; }
    st.grip = g;
    st.lastSnap = null;
    dragGrip = { g: g };
    if (g === 'p') {
      trace('按住钉（调节态）→ 等 300ms');
      // 按住钉不动 300ms = 拆开/装回这颗钉；动起来才算拖
      holdPress = { k: st.pinIdx, x: d.x, y: d.y };
      startHold();
    } else {
      applyGrip(d);
    }
    return;
  }

  // 已有螺线：整条 = 平移；外端 = 缩放+旋转；单击空白 = 什么都不做
  var has = !!(st.center && st.rEnd);
  if (has) {
    var ohs = outerPts();
    for (var hi = 0; hi < ohs.length; hi++) {
      var oh = ohs[hi];
      if (Math.hypot(d.x - oh.x, d.y - oh.y) * view.scale * view.zoom > 12) continue;
      // 0.5.6：有钉时「外端手柄」就是钉本身，所以同一个点上有两条语义——
      // 按住不动 300ms = 进调节态 + 加钉，一动起来仍然是缩放/旋转。
      if (st.pinMode === 'tag' && st.pin) {
        trace('外端手柄 #' + hi + ' = 钉 → 等 300ms（动了才是缩放）');
        holdPress = { k: hi, x: d.x, y: d.y, add: true };
        startHold();
      } else {
        trace('外端手柄 #' + hi + ' → 缩放+旋转');
      }
      drag = { mode: 'scale', had: true, x: d.x, y: d.y, moved: false,
               c0: { x: st.center.x, y: st.center.y }, r0: st.rEnd, thv0: st.thetaV,
               d0: Math.max(1, Math.hypot(oh.x - st.center.x, oh.y - st.center.y)),
               a0: Math.atan2(oh.y - st.center.y, oh.x - st.center.x) };
      $('cv').style.cursor = 'crosshair';
      return;
    }
    if (centerHit(d) || inShell(d) || distToArms(d) * view.scale * view.zoom <= 8) {
      trace('壳内/曲线带 → 平移');
      drag = { mode: 'move', had: true, x: d.x, y: d.y, moved: false,
               c0: { x: st.center.x, y: st.center.y } };
      $('cv').style.cursor = 'move';
      return;
    }
  }
  // B1：已有螺线时点空白什么都不做（以前会落进 size 分支，手一抖就把尾端甩到光标）
  if (has) { drag = null; trace('空白 → 无操作'); return; }
  trace('空白（无螺线）→ 定圆心');
  drag = { mode: 'size', had: false, x: d.x, y: d.y, moved: false };
}
function onMove(e) {
  var r = $('cv').getBoundingClientRect();
  var d = s2d(e.clientX - r.left, e.clientY - r.top);
  if (drag && drag.mode === 'pan') {
    view.panX = drag.px + (e.clientX - drag.sx);
    view.panY = drag.py + (e.clientY - drag.sy);
    draw(); return;
  }
  if (dragGrip) {
    if (holdPress) {
      var hp1 = Math.hypot(d.x - holdPress.x, d.y - holdPress.y) * view.scale * view.zoom;
      if (hp1 > 6) clearHold('已挪 ' + hp1.toFixed(1) + 'px');
      else return;
    }
    st.ctrlNow = !!(e.ctrlKey || e.metaKey); applyGrip(d); return;
  }
  if (!drag) {
    // 非调节态按在钉上时没有 drag：移动超过阈值就得把长按取消，否则拖走以后照样会触发
    if (holdPress) {
      var hp3 = Math.hypot(d.x - holdPress.x, d.y - holdPress.y) * view.scale * view.zoom;
      if (hp3 > 6) clearHold('已挪 ' + hp3.toFixed(1) + 'px');
    }
    return;
  }

  if (!drag.moved && Math.hypot(d.x - drag.x, d.y - drag.y) * view.scale * view.zoom > 3) drag.moved = true;
  if (!drag.moved) return;
  // 长按还没定案：动过 6px 才算真想拖，否则先不动（否则按钉 300ms 的过程里形状已经被改了）
  if (holdPress) {
    var hp2 = Math.hypot(d.x - holdPress.x, d.y - holdPress.y) * view.scale * view.zoom;
    if (hp2 > 6) clearHold('已挪 ' + hp2.toFixed(1) + 'px');
    else return;
  }

  if (drag.mode === 'move') {
    var nc = { x: drag.c0.x + (d.x - drag.x), y: drag.c0.y + (d.y - drag.y) };
    var spM = snapPt(nc);
    if (spM) { st.center = { x: spM.x, y: spM.y }; st.lastSnap = spM; }
    else { st.center = nc; st.lastSnap = null; }
    draw(); return;
  }

  if (drag.mode === 'scale') {
    var spS = snapPt(d);
    if (spS) { d = { x: spS.x, y: spS.y }; st.lastSnap = spS; } else { st.lastSnap = null; }
    var sdx = d.x - st.center.x, sdy = d.y - st.center.y;
    var sdist = Math.hypot(sdx, sdy);
    if (sdist < 1) return;
    if (!e.altKey) st.rEnd = Math.max(1, drag.r0 * sdist / drag.d0);
    if (!e.shiftKey) st.thetaV = drag.thv0 + (Math.atan2(sdy, sdx) - drag.a0);
    materializePin();
    draw(); return;
  }

  if (!st.center) { st.center = { x: drag.x, y: drag.y }; }
  var spZ = snapPt(d);
  if (spZ) { d = { x: spZ.x, y: spZ.y }; st.lastSnap = spZ; } else { st.lastSnap = null; }
  var dx = d.x - st.center.x, dy = d.y - st.center.y;
  var dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  st.rEnd = dist; st.thetaV = Math.atan2(dy, dx);
  materializePin();
  draw();
}
/** 预设置的钉是相对的：等有了圆心/尺寸再按 rRatio + backDeg 落到画布上 */
function materializePin() {
  if (!st.pendingPin || !st.center || !st.rEnd) return;
  st.pinRel = { rRatio: st.pendingPin.rRatio, backDeg: st.pendingPin.backDeg,
                angDeg: st.pendingPin.angDeg };
  st.pendingPin = null;
  var P = pinFromRel(st.pinRel);
  if (P) st.pin = P;
}
function onUp(e) {
  clearHold();
  trace('抬起 ' + (drag ? drag.mode + (drag.moved ? '(已动)' : '(未动)') : (dragGrip ? '抓手' : '空')));
  if (drag && drag.mode === 'pan') {
    drag = null; $('cv').style.cursor = spaceDown ? 'grab' : 'default'; return;
  }
  if (dragGrip) { dragGrip = null; st.grip = null; st.lastSnap = null; st.ctrlNow = false; st.c2Axis = null; draw(); return; }
  if (!drag) return;
  var r = $('cv').getBoundingClientRect();
  if (!drag.moved && !drag.had) {
    // 还没有螺线：单击只定圆心，半径留给接下来那次拖动
    var pc = s2d(e.clientX - r.left, e.clientY - r.top);
    var spC = snapPt(pc);
    st.center = spC ? { x: spC.x, y: spC.y } : pc;
    if (spC) toast('圆心已吸附到' + spC.kind);
    st.rEnd = null; st.thetaV = null;
  }
  // 已有螺线时单击空白：忽略，不重开也不清空（要重来按 Esc）
  st.lastSnap = null;
  drag = null;
  $('cv').style.cursor = st.adjust ? 'crosshair' : 'default';
  draw();
}

// ------------------------------------------------------------------ 参数控件
function syncUI() {
  try { return syncUI$.apply(this, arguments); }
  catch (e) { showFatal('syncUI 出错：' + briefErr(e)); }
}
function syncUI$() {
  setPills($('seg-family'), st.family);
  if ($('seg-pinkind')) setPills($('seg-pinkind'), st.pinKind);   // 0.5.20：改用每行内的按钮
  // 钉不再反解形状：所有显示都直接读用户输入
  var solved = false, sv = null;
  $('in-turns').value = num(sv ? sv.turns : st.turns, 2);
  $('in-arms').value = st.arms;
  $('in-growth').value = num(sv && st.family === 'log' ? sv.growth : st.growth, 3);
  $('row-growth').hidden = st.family !== 'log';
  $('sw-dir').classList.toggle('on', !st.ccw);   // on = 顺
  $('sw-dir').querySelector('.lbl').textContent = st.ccw ? '逆' : '顺';
  $('sw-mirror').classList.toggle('on', st.mirror);
  $('sw-mirror').querySelector('.lbl').textContent = st.mirror ? '开' : '关';
  // 中段经过时圈数/放大率由钉解出：显示解出来的值并只读
  $('in-growth').readOnly = !!(solved && st.family === 'log');
  $('in-growth').classList.toggle('ro', $('in-growth').readOnly);
  $('in-turns').readOnly = !!solved;
  $('in-turns').classList.toggle('ro', !!solved);
  $('hint-turns').hidden = !solved;
  if (solved) $('hint-turns').textContent = '由钉解出';
  // 放大率同样：解出来的时候右边那行静态提示要换掉，否则「64.955」旁边写着「黄金 6.854」自相矛盾
  $('hint-growth').textContent = solved ? '由钉解出' : '黄金 6.854';
  updateSaveBtn();
}
/* 0.5.9：中文输入法（全角数字 / 组字态）会把数字吃掉。
   type=number 遇到全角直接丢弃，keydown 的 e.key 在组字时是 "Process"，
   所以这两条路都不可靠 —— 改由物理键位 e.code 手动落字，落完再统一提交。 */
function numKeys(inp, allowDot, allowMinus, commit) {
  inp.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = null, code = e.code || '';
    var m = /^(?:Digit|Numpad)([0-9])$/.exec(code);
    if (m) k = m[1];
    else if (e.key && /^[0-9]$/.test(e.key)) k = e.key;
    else if (e.key && /^[\uFF10-\uFF19]$/.test(e.key)) k = String.fromCharCode(e.key.charCodeAt(0) - 0xFEE0);
    else if (allowDot && (e.key === '.' || e.key === '\uFF0E' || e.key === '\u3002')) k = '.';
    else if (allowMinus && (e.key === '-' || e.key === '\uFF0D' || e.key === '\u2212')) k = '-';
    if (k == null) return;
    e.preventDefault();
    if (e.stopPropagation) e.stopPropagation();
    if (inp.readOnly) return;
    var v = inp.value, a = inp.selectionStart, b = inp.selectionEnd;
    if (typeof a !== 'number') { a = v.length; b = v.length; }
    inp.value = v.slice(0, a) + k + v.slice(b);
    try { inp.setSelectionRange(a + 1, a + 1); } catch (e0) {}
    trace('数字输入 “' + k + '” → ' + inp.value);
  });
  // 只在失焦 / 回车时提交，边打边提交会被 clamp 抢走（"0.5" 打到 "0" 就被改成 0.1）
  inp.addEventListener('blur', function () { if (commit) commit(); });
  inp.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (commit) commit();
    try { inp.blur(); } catch (e0) {}
  });
}

function bindUI() {
  $('seg-family').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    st.family = b.getAttribute('data-v'); syncUI(); draw();
  });
  if ($('seg-pinkind')) $('seg-pinkind').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    setPinKind(b.getAttribute('data-v'));
  });
  $('pin-list').addEventListener('click', function (e) {
    var row = e.target.closest('.prow'); if (!row) return;
    var k = parseInt(row.getAttribute('data-k'), 10);
    if (!(k >= 0)) return;
    var sw = e.target.closest('.psw');
    var kd = e.target.closest('.pkind button');
    if (sw) {                      // 开关：亮=已接管（独立），灰=跟随对称组
      if (k !== st.pinIdx) switchPinIdx(k);
      if (!st.adjust) enterAdjust();
      togglePinLink(k);
      draw();
      return;
    }
    if (kd) {                      // 每颗钉自己的相对/绝对
      if (k !== st.pinIdx) switchPinIdx(k);
      setPinKind(kd.getAttribute('data-v'));
      draw();
      return;
    }
    if (k !== st.pinIdx) switchPinIdx(k);
    if (!st.adjust) enterAdjust();
    draw();
  });
  $('btn-fit').addEventListener('click', function () { fitView(); draw(); });
  $('sw-dir').addEventListener('click', function () { st.ccw = !st.ccw; syncUI(); draw(); });
  $('sw-mirror').addEventListener('click', function () { st.mirror = !st.mirror; syncUI(); draw(); });

  // 数字输入：只在聚焦时响应滚轮
  [['in-turns', 0.25, 0.1, 20, 1], ['in-arms', 1, 1, 8, 0], ['in-growth', 0.1, 1.02, 400, 3]].forEach(function (cfg) {
    var el = $(cfg[0]);
    numKeys(el, cfg[0] !== 'in-arms', false, function () {
      el.dispatchEvent(new Event('change'));
    });
    el.addEventListener('wheel', function (e) {
      if (document.activeElement !== el) return;
      e.preventDefault();
      if (el.readOnly) return;
      var step = cfg[1] * (e.shiftKey ? 4 : 1);
      var v = (+el.value || 0) + (e.deltaY < 0 ? step : -step);
      v = clamp(v, cfg[2], cfg[3]);
      el.value = num(v, cfg[4] === 0 ? 0 : 2);
      el.dispatchEvent(new Event('change'));
    }, { passive: false });
    el.addEventListener('blur', function () {
      el.dispatchEvent(new Event('change'));
    });
    el.addEventListener('change', function () {
      var v = clamp(+el.value || cfg[2], cfg[2], cfg[3]);
      if (cfg[0] === 'in-turns') st.turns = v;
      else if (cfg[0] === 'in-arms') st.arms = Math.round(v);
      else st.growth = v;
      syncUI(); draw();
    });
  });

  var cv = $('cv');
  cv.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  cv.addEventListener('wheel', function (e) {
    // 照 Illustrator 的四个键：滚轮=上下、Ctrl=左右、Shift=加速上下、Alt=缩放
    e.preventDefault();
    var rc = cv.getBoundingClientRect();
    var step = e.deltaY || e.deltaX || 0;
    var lim = 2000;
    trace('滚轮 ' + (e.altKey ? 'Alt 缩放 ' + Math.round((view.zoom || 1) * 100) + '%'
      : e.ctrlKey ? 'Ctrl 横移'
      : e.shiftKey ? 'Shift 加速纵移' : '纵向平移'));
    if (e.altKey) {
      zoomAt(e.clientX - rc.left, e.clientY - rc.top, step < 0 ? 1.12 : 1 / 1.12);
    } else if (e.ctrlKey) {
      view.panX = clamp((view.panX || 0) - step, -lim, lim);
      draw();
    } else if (e.shiftKey) {
      view.panY = clamp((view.panY || 0) - step * 4, -lim, lim);
      draw();
    } else {
      view.panY = clamp((view.panY || 0) - step, -lim, lim);
      draw();
    }
  }, { passive: false });
  cv.addEventListener('dblclick', function (e) {
    e.preventDefault();
    var r0 = cv.getBoundingClientRect();
    // 调节态里双击 C2（含与 P 重合）＝长度复位；双击别处＝退出（钉保留）
    if (st.adjust) {
      var dd = s2d(e.clientX - r0.left, e.clientY - r0.top);
      var kd = st.pinMode === 'tag' ? hitAnyPin(dd) : -1;
      if (kd >= 0 && kd !== st.pinIdx) switchPinIdx(kd);
      var hp = st.pinMode === 'tag' ? hitTagGrip(dd) : null;
      var gp0 = gripPts();
      var same = gp0 ? Math.hypot(gp0.c2.x - gp0.p.x, gp0.c2.y - gp0.p.y) < 3 : false;
      if (hp === 'c2' || (hp === 'p' && same)) { trace('双击 → 手柄长度复位'); resetC2(); return; }
      trace('双击 → 退出调节态');
      exitAdjust(); return;
    }
    // 已有钉：双击任意处都进调节态
    if (st.pinMode === 'tag' && st.pin) { trace('双击 → 进调节态'); enterAdjust(); return; }
    if (!st.center || !st.rEnd) return;
    // 没有钉：在双击处召唤一个，并直接进调节态
    var d = s2d(e.clientX - r0.left, e.clientY - r0.top);
    st.pinMode = 'tag';
    st.pins = []; st.pinIdx = 0;      // 重新召唤 = 所有臂都从这一颗钉重新继承
    trace('双击 → 落钉 (' + d.x.toFixed(1) + ',' + d.y.toFixed(1) + ')');
    setPinAt(d);
    enterAdjust();
    toast('已在双击处落钉 · 双击任意处退出');
  });
  window.addEventListener('resize', function () { layout(); draw(); });
}

// ------------------------------------------------------------------ 应用
function apply() {
  var box = $('applyChk');
  var step = 'init';
  var mark = function (k) { step = k; if (box) { box.className = 'achk'; box.textContent = '应用：' + k; } };
  try {
  mark('解析参数');
  var o = makeOpt();
  if (!o) { if (box) { box.className = 'achk bad'; box.textContent = '应用失败：参数不全（缺圆心或半径），先在预览上点一下、拖一下'; } return; }
  var sol = S.solve(o);
  var arms = S.buildArms(sol, o);
  var payload = {
    center: { x: o.cx, y: o.cy },
    arms: arms.map(function (arm) {
      return arm.map(function (a) {
        return [num(a.x, 3), num(a.y, 3), num(a.inX, 3), num(a.inY, 3), num(a.outX, 3), num(a.outY, 3)];
      });
    }),
    meta: {
      family: st.family, turns: num(sol.turns, 3), arms: o.arms,
      density: st.density, mirror: !!st.mirror, dir: st.ccw ? 'ccw' : 'cw',
      pin: sol.pin ? { rRatio: num(sol.pin.rRatio, 4), backDeg: num(sol.pin.backRad * R2D, 2) } : null
    }
  };
  $('btn-apply').disabled = true;
  hostEval('BS.apply(' + jsLit(JSON.stringify(payload)) + ')', function (r) {
    refreshApply();
    var d = null;
    try { d = JSON.parse(r); } catch (e) { d = null; }
    var box = $('applyChk');
    if (!d) {
      box.className = 'achk bad';
      box.textContent = '应用失败：宿主没返回 JSON ｜ ' + String(r).slice(0, 200);
      toast('应用失败：宿主没返回 JSON');
      return;
    }
    if (d.ok) {
      var bb = d.bounds
        ? '[' + [0, 1, 2, 3].map(function (i) { return Number(d.bounds[i]).toFixed(2); }).join(', ') + ']'
        : '未回读';
      box.className = 'achk ok';
      box.textContent = '已写入 ' + d.paths + ' 条路径 · 图层「' + (d.layer || '?') + '」· 包围盒 ' + bb + ' · 组名「' + d.name + '」';
      toast('已生成 · ' + d.name);
    } else {
      box.className = 'achk bad';
      box.textContent = '应用失败：' + (d.msg || '未知错误');
      toast('应用失败：' + (d.msg || '未知错误'));
    }
  });
  } catch (err) {
    if (box) { box.className = 'achk bad'; box.textContent = '应用异常（' + step + '）：' + (err && err.message ? err.message : String(err)); }
    try { logErr('apply', err); } catch (e9) {}
  }
}

// ------------------------------------------------------------------ 预设
var PKEY = 'bs.presets.v1';
function purgeOldPresets() {
  try {
    if (localStorage.getItem('bs.purge.v2')) return;
    var raw = localStorage.getItem(PKEY);
    if (raw) logErr('preset-purge ' + new Date().toISOString() + ' ' + raw);
    localStorage.removeItem(PKEY);
    localStorage.setItem('bs.purge.v2', new Date().toISOString().slice(0, 10));
    trace('presets:purged');
  } catch (e) {}
}
function loadPresets() {
  try { var a = JSON.parse(localStorage.getItem(PKEY) || '[]'); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function storePresets(a) {
  try { localStorage.setItem(PKEY, JSON.stringify(a)); } catch (e) { toast('预设保存失败（存储不可用）'); }
}
function curParams() {
  var o = makeOpt();
  var sol = o ? S.solve(o) : null;
  var base = {
    v: 1, family: st.family,
    grow: num(sol ? sol.growth : st.growth, 3),
    turns: num(sol ? sol.turns : st.turns, 3),
    arms: st.arms, density: st.density, mirror: !!st.mirror, dir: st.ccw ? 'ccw' : 'cw',
    pin: null
  };
  if (st.pinMode === 'tag' && st.pin && st.center && st.rEnd) {
    var dx = st.pin.x - st.center.x, dy = st.pin.y - st.center.y;
    var ang = ((Math.atan2(dy, dx) - st.thetaV) * R2D + 540) % 360 - 180;
    base.pin = {
      mode: 'tag',
      rRatio: num(Math.hypot(dx, dy) / st.rEnd, 4),
      angDeg: num(ang, 2),
      cutFrac: num(st.cutFrac || 0.2, 4),
      c2: { k: num(st.c2.k, 4), angDeg: num(st.c2.ang * R2D, 2) },
      kind: st.pinKind
    };
    // 0.5.1 多钉：附加字段 pins；pin 仍写「臂 0」，这样旧版/旧预设读到的还是同一条尾巴
    saveActivePin();
    var listP = (st.pins || []).slice(0, Math.max(1, Math.round(st.arms || 1)));
    if (listP.length) {
      base.pins = listP.map(function (q) {
        return { rRatio: num(q.rel ? q.rel.rRatio : 1, 4),
                 angDeg: num(q.rel ? q.rel.angDeg : 0, 2),
                 cutFrac: num(q.cutFrac == null ? 0.2 : q.cutFrac, 4),
                 c2: { k: num(q.c2Rel ? q.c2Rel.k : 1 / 3, 4),
                       angDeg: num((q.c2Rel ? q.c2Rel.ang : 0) * R2D, 2) },
                 c2Off: q.c2Off ? { dx: num(q.c2Off.dx, 4), dy: num(q.c2Off.dy, 4) } : null,
                 pinAbs: q.pinAbs ? { x: num(q.pinAbs.x, 3), y: num(q.pinAbs.y, 3) } : null,
                 L: q.linked ? 1 : 0 };
      });
      base.pin = { mode: 'tag', rRatio: base.pins[0].rRatio, angDeg: base.pins[0].angDeg,
                   cutFrac: base.pins[0].cutFrac, c2: base.pins[0].c2, kind: st.pinKind };
    }
  }
  return base;
}
function sig(p) {
  // 只比用户能改的输入，且位数统一到足够粗：避免「载入→回算→再取整」造成永远判为已改动
  var r = function (v, n) { var k = Math.pow(10, n); return Math.round((Number(v) || 0) * k) / k; };
  var pin = p.pin ? {
    m: p.pin.mode, r: r(p.pin.rRatio, 3), b: r(p.pin.backDeg, 1), a: r(p.pin.angDeg, 1),
    c: r(p.pin.cutFrac, 3), k: p.pin.c2 ? r(p.pin.c2.k, 3) : null, ca: p.pin.c2 ? r(p.pin.c2.angDeg, 1) : null
  } : null;
  return JSON.stringify({ f: p.family, g: r(p.grow, 2), t: r(p.turns, 3), n: p.arms, d: p.density, mi: !!p.mirror, di: p.dir, pin: pin });
}
function dirtyNow() {
  if (!st.editing) return true;
  try { return sig(curParams()) !== sig(st.editing); } catch (e) { return true; }
}
function updateSaveBtn() {
  var b = $('btn-save');
  if (!b) return;
  var dirty = dirtyNow();
  b.textContent = dirty ? '保存预设' : '重命名';
  b.title = dirty ? '把当前参数存成预设' : '当前预设没有改动，点这里是重命名';
}
function presetMeta(p) {
  var f = p.family === 'log' ? '对数' : (p.family === 'fermat' ? '费马' : '阿基米德');
  return f + ' · ' + p.turns + '圈 · ' + p.arms + '臂';
}
function renderPresets() {
  var list = loadPresets();
  var kw = ($('p-filter').value || '').trim().toLowerCase();
  var box = $('p-list');
  var shown = list.filter(function (p) { return !kw || p.name.toLowerCase().indexOf(kw) >= 0; });
  $('p-count').textContent = list.length;
  $('btn-pname').textContent = st.editing ? st.editing.name : (list.length ? '预设 ' + list.length : '无预设');
  box.innerHTML = '';
  if (!list.length) {
    box.innerHTML = '<div class="dempty">还没有预设。<br>调好参数后点「存为预设」。</div>';
    return;
  }
  if (!shown.length) {
    box.innerHTML = '<div class="dempty">没有匹配「' + $('p-filter').value + '」的预设</div>';
    return;
  }
  shown.forEach(function (p) {
    var row = document.createElement('div');
    row.className = 'prow' + (st.editing && st.editing === p ? ' active' : '');
    var b = document.createElement('button');
    b.className = 'pname2'; b.textContent = p.name; b.title = p.name;
    b.addEventListener('click', function () { loadPreset(p); });
    var m = document.createElement('span');
    m.className = 'pmeta'; m.textContent = presetMeta(p);
    var x = document.createElement('button');
    x.className = 'mini'; x.textContent = '×'; x.title = '删除';
    x.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var arr = loadPresets().filter(function (q) { return q !== p; });
      storePresets(arr);
      if (st.editing === p) st.editing = null;
      renderPresets();
    });
    row.appendChild(b); row.appendChild(m); row.appendChild(x);
    box.appendChild(row);
  });
}
function loadPreset(p) {
  st.family = p.family;
  st.growth = p.grow; st.turns = p.turns; st.arms = p.arms;
  st.density = p.density; st.mirror = !!p.mirror; st.ccw = p.dir !== 'cw';
  st.pendingPin = null;
  st.pinMode = 'none'; st.pin = null;
  // B3：mid/end 两种模式已撤，旧预设不再复活（不然会出现「钉存在、开关是关、没有抓手」）
  if (p.pin && p.pin.mode === 'tag') {
    st.pinMode = 'tag';
    st.cutFrac = p.pin.cutFrac || 0.2;
    st.c2 = p.pin.c2 ? { k: p.pin.c2.k, ang: p.pin.c2.angDeg * D2R } : { k: 1 / 3, ang: 0 };
    // 0.1.23：c2Abs 是运行时真值。预设里是相对量，等这次 draw 拿到 P/E 后还原一次。
    st.c2Abs = null; st.c2Restore = { k: st.c2.k, ang: st.c2.ang };
    st.c2Rel = { k: st.c2.k, ang: st.c2.ang };
    // 预设只存相对量：载入后不管哪种钉，都按相对量落位
    // 0.5.20：钉的性质不再写进预设——载入一律按相对钉还原（沿用「绝对钉视为相对钉」的旧结论）。
    // 绝对钉的坐标是文档系的，换个形状再套回去没有意义。
    st.pinKind = 'rel'; savePinKind();
    st.pinRel = { rRatio: p.pin.rRatio, backDeg: p.pin.backDeg, angDeg: p.pin.angDeg };
    if (!st.center || !st.rEnd) { st.pendingPin = st.pinRel; st.pin = null; }
    else { st.pendingPin = null; var P0 = pinFromRel(st.pinRel); if (P0) st.pin = P0; }
    // 0.5.1 多钉：附加字段 pins（旧预设没有，退回单钉）
    st.pins = [];
    st.pinIdx = 0;
    if (p.pins && p.pins.length) {
      st.pins = p.pins.map(function (q) {
        var r = blankPin();
        r.rel = { rRatio: q.rRatio, angDeg: q.angDeg || 0 };
        r.cutFrac = q.cutFrac == null ? 0.2 : q.cutFrac;
        r.c2Rel = q.c2 ? { k: q.c2.k, ang: (q.c2.angDeg || 0) * D2R } : { k: 1 / 3, ang: 0 };
        r.c2Off = q.c2Off ? { dx: q.c2Off.dx, dy: q.c2Off.dy } : null;
        r.pinAbs = q.pinAbs ? { x: q.pinAbs.x, y: q.pinAbs.y } : null;
        return r;
      });
      // 0.5.3 对称：显式标了 L=1 的臂共用同一个对象；旧预设没有 L，保持各自独立
      var masterP = null;
      for (var mi = 0; mi < st.pins.length; mi++) {
        if (p.pins[mi] && p.pins[mi].L) {
          if (!masterP) { masterP = st.pins[mi]; masterP.linked = true; }
          else { st.pins[mi] = masterP; }
        } else { st.pins[mi].linked = false; }
      }
      // 0.5.12：绝对钉按臂隔离 —— 预设里带了 pinAbs 就各用各的
      if (st.pinKind === 'abs' && p.pins.some(function (q) { return !!q.pinAbs; })) {
        for (var ai = 0; ai < st.pins.length; ai++) {
          st.pins[ai].linked = false;
          if (p.pins[ai] && p.pins[ai].pinAbs) st.pins[ai].pinAbs = { x: p.pins[ai].pinAbs.x, y: p.pins[ai].pinAbs.y };
        }
        if (st.pins[0].pinAbs) st.pin = { x: st.pins[0].pinAbs.x, y: st.pins[0].pinAbs.y };
      }
      // 视图字段对齐臂 0（预设里的 pin 是臂 0，但当前臂可能不是，不对齐就会把臂 0 写坏）
      st.pinIdx = 0;
      if (st.pins[0].rel) st.pinRel = { rRatio: st.pins[0].rel.rRatio, angDeg: st.pins[0].rel.angDeg };
      st.cutFrac = st.pins[0].cutFrac;
      var c0r = st.pins[0].c2Rel || { k: 1 / 3, ang: 0 };
      st.c2 = { k: c0r.k, ang: c0r.ang }; st.c2Rel = { k: c0r.k, ang: c0r.ang };
      if (!st.center || !st.rEnd) { st.pendingPin = st.pinRel; st.pin = null; }
      else { var P2 = pinFromRel(st.pinRel); if (P2) st.pin = P2; }
    }
  }
  st.editing = p;
  syncUI(); draw(); renderPresets();
  toast('已载入「' + p.name + '」，拖出大小即可应用');
}
function openSaveDialog() {
  var list = loadPresets();
  var isRename = !dirtyNow();
  $('dlg-title').textContent = isRename ? '重命名' : '保存预设';
  var n = list.filter(function (p) { return /^新建预设\d+$/.test(p.name); }).length;
  $('dlg-input').value = isRename ? st.editing.name : '新建预设' + (n + 1);
  $('mask').classList.add('on');
  $('dlg-input').focus(); $('dlg-input').select();
  $('dlg-ok').onclick = function () {
    var name = ($('dlg-input').value || '').trim();
    if (!name) { toast('名字不能为空'); return; }
    var arr = loadPresets();
    var dup = arr.filter(function (p) { return p.name === name && p !== st.editing; });
    if (dup.length) { toast('已有同名预设'); return; }
    var p = curParams(); p.name = name;
    if (isRename) {
      st.editing.name = name;
    } else if (st.editing && arr.indexOf(st.editing) >= 0) {
      arr[arr.indexOf(st.editing)] = p; st.editing = p;
    } else {
      arr.push(p); st.editing = p;
    }
    storePresets(arr);
    $('mask').classList.remove('on');
    renderPresets(); syncUI();
    toast(isRename ? '已重命名' : '已保存');
  };
}
function bindPresets() {
  $('btn-pname').addEventListener('click', function () {
    document.body.classList.add('drawer-open');
    ensureWidth(1);
    renderPresets();
  });
  $('btn-dclose').addEventListener('click', function () {
    document.body.classList.remove('drawer-open');
    ensureWidth(-1);
  });
  $('p-filter').addEventListener('input', renderPresets);
  $('btn-autocut').addEventListener('click', autoCut);
  $('btn-ref').addEventListener('click', refRefresh);
  $('btn-reftog').addEventListener('click', function () { st.refOn = !st.refOn; refInfo(); draw(); });
  $('btn-apply').addEventListener('click', apply);
  $('btn-save').addEventListener('click', openSaveDialog);
  // 兜底：万一某个绑定点被后续改动绕掉，用委托再兜一层（重复调用由入口幂等判断挡住）
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'btn-apply' && !t.disabled) apply();
    else if (t.id === 'btn-save') openSaveDialog();
  });
  $('dlg-cancel').addEventListener('click', function () { $('mask').classList.remove('on'); });
  $('mask').addEventListener('click', function (e) { if (e.target === $('mask')) $('mask').classList.remove('on'); });
}
// 抽屉把面板撑宽（照 BetterRotate：只在真正能撑的时候撑，关时只收回自己撑的部分）
var DRAWER_W = 300, grew = false;
function ensureWidth(dir) {
  try {
    if (!window.__adobe_cep__) return;
    var w = window.innerWidth || 0;
    if (dir > 0) {
      if (w > 0 && w < 1120) {
        window.__adobe_cep__.resizeContent(Math.min(1600, w + DRAWER_W), window.innerHeight);
        grew = true;
      }
    } else if (grew) {
      window.__adobe_cep__.resizeContent(Math.max(320, w - DRAWER_W), window.innerHeight);
      grew = false;
    }
  } catch (e) { /* 浏览器里没有 cep */ }
}

// ------------------------------------------------------------------ 更新
function bindUpdate() {
  $('btn-upd').addEventListener('click', function () {
    toast('还没接更新通道，正式发布后启用', 2600);
  });
}

// 离线 QA：?demo=1 预置一个可看的姿态（不影响正常使用）
function seedDemo() {
  var s = location.search || '';
  if (s.indexOf('demo') < 0) return;
  var q = {};
  s.replace(/^\?/, '').split('&').forEach(function (kv) {
    var a = kv.split('=');
    q[a[0]] = a[1];
  });
  if (q.presets) {
    // 布局压测：塞几条预设（含超长名）再看抽屉
    try {
      localStorage.setItem('bs.presets.v1', JSON.stringify([
        { v: 1, name: '阿基米德基准', family: 'arch', turns: 3, arms: 3, density: 8, mirror: false, ccw: true, pin: null },
        { v: 1, name: '对数·黄金比例·两条臂·中段经过外缘 55% 的版本', family: 'log', growth: 6.854, turns: 2.5, arms: 2, density: 8, mirror: true, ccw: true, pin: { mode: 'mid', rRatio: 0.55, backDeg: 63 } },
        { v: 1, name: '费马四圈', family: 'fermat', turns: 4, arms: 1, density: 6, mirror: false, ccw: true, pin: { mode: 'end', rRatio: 1, backDeg: 0 } }
      ]));
    } catch (e) {}
  }
  if (q.drawer) st.openDrawer = true;
  if (q.autoclick) st._autoclick = q.autoclick;
  if (q.empty) { st.center = null; st.rEnd = null; return; }
  st.center = { x: 0, y: 0 };      // 没有画板之后，演示螺线就摆在原点
  st.rEnd = 250;
  st.thetaV = -Math.PI / 2;
  if (q.family) st.family = q.family;
  if (q.arms) st.arms = +q.arms;
  if (q.turns) st.turns = +q.turns;
  if (q.density) st.density = +q.density;
  if (q.mirror) st.mirror = true;
  if (q.adjust !== undefined) { st.adjust = true; $('cv').style.cursor = 'crosshair'; }
  if (q.pin === 'tag' || q.pin === 'mid' || q.pin === 'end') {
    // mid/end 两个模式已撤；演示里一律落到「末端脱轨」
    st.pinMode = 'tag';
    var a2 = st.thetaV + 1.15;
    st.pin = { x: st.center.x + 1.02 * st.rEnd * Math.cos(a2), y: st.center.y + 1.02 * st.rEnd * Math.sin(a2) };
  }
  if (q.pinkind === 'abs') st.pinKind = 'abs';
  if (st.pinMode !== 'none' && st.pin) st.pinRel = st.pinKind === 'abs' ? null : pinToRel(st.pin);
}

document.addEventListener('keydown', function (ev) {
  var kk = ev.key;
  trace('按键 ' + (kk.length > 1 ? kk : '“' + kk + '”'));
  if (kk === ' ' || kk === 'Spacebar') {
    if (!spaceDown) { spaceDown = true; if (!drag) $('cv').style.cursor = 'grab'; }
    if (((ev.target || {}).tagName) !== 'INPUT') ev.preventDefault();
    return;
  }
  if (kk === 'Backspace') {
    if (st.adjust) { ev.preventDefault(); exitAdjust(); toast('已退出调节'); }
    return;
  }
  if (kk === 'Delete' || kk === 'Del') {
    if (st.pinMode === 'tag' && st.pin) {
      ev.preventDefault();
      // 0.5.17：多钉形态下 Delete 只作用于当前臂——已拆开的那条并回对称组；
      // 它本来就在组里，才按「删整条尾巴」处理（两次 Delete 可以一路退回无钉）。
      if (st.multi && Array.isArray(st.pins) && st.pins.length > 1 && !pinLinked(st.pinIdx)) {
        var kd = st.pinIdx;
        relinkOne(kd);
        st.c2Off = null;
        loadActivePin(); syncPin(); syncUI(); draw();
        toast('第 ' + (kd + 1) + ' 条已并回对称组');
        return;
      }
      st.pin = null; st.pinRel = null; st.pendingPin = null; st.pinMode = 'none';
      exitAdjust(); toast('已删除钉');
    }
    return;
  }
  if (kk !== 'Escape' && kk !== 'Esc') return;
  var tg = (ev.target && ev.target.tagName) || '';
  if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT') {
    // 输入框里按 Esc = 只还原数值，绝不碰螺线
    try { ev.target.blur(); } catch (e0) {}
    syncUI(); draw();
    toast('已还原输入值');
    return;
  }
  if (st.adjust) { exitAdjust(); return; }
  // 不在调节态时：Esc 清空当前这根，好重新点一个圆心（单击空白现在只忽略，不再重开）
  if (!drag && !dragGrip && st.center) {
    st.center = null; st.rEnd = null; st.thetaV = null;
    st.pin = null; st.pinRel = null; st.pendingPin = null;
    syncUI(); draw();
    toast('已清空，点一下画布重新定圆心');
  }
});

document.addEventListener('keyup', function (ev) {
  var kk = ev.key;
  if (kk === ' ' || kk === 'Spacebar') {
    spaceDown = false;
    if (!drag) $('cv').style.cursor = 'default';
  }
});

// 演示/离线截图用：?demo&ref 造一个假的「参考选区」，让风格能在浏览器里看
function seedFakeRef() {
  // 没有画板之后演示件直接写在世界坐标里（围在原点附近）
  var circle = [], i, a, cx = -260, cy = 180, r = 220;
  for (i = 0; i < 64; i++) { a = i / 64 * Math.PI * 2; circle.push([cx + r * Math.cos(a), cy + r * Math.sin(a), 0, 0, 0, 0]); }
  var qx0 = -520, qy0 = -420, qx1 = -60, qy1 = -40;
  var sq = [[qx0, qy0, 0, 0, 0, 0], [qx1, qy0, 0, 0, 0, 0], [qx1, qy1, 0, 0, 0, 0], [qx0, qy1, 0, 0, 0, 0]];
  // 4 锚点的真贝塞尔圆（Ai 里画一个圆就是 4 个锚点）：专门盯闭合段。
  // 若 closePath() 拉直线，这里会出现一条极显眼的弦。
  var K = 0.5522847498;
  var fx = 360, fy = -240, fr = 150;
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
  };
  st.refOn = true;
  try { refInfo(); } catch (e) {}
  try { buildSnap(); } catch (e) {}   // 演示也要有中心候选，否则和真机不一样
}

// ------------------------------------------------------------------ 启动
trace('boot');
loadPinKind();
bindUI(); trace('ui:bound'); bindPresets(); trace('presets:bound'); bindUpdate(); trace('update:bound');
try { refInfo(); } catch (eR0) {}
// 启动自证：万一又是「点了没反应」，这一行会自己说出新代码有没有加载
try {
  $('applyChk').textContent = 'JS 已加载 · Ctrl+Enter 应用 · Ctrl+R 刷新选区';
  var hintEl = $('pin-hint');
  if (hintEl) {
    hintEl.textContent = st.pin
      ? '长按约束钉进入多钉模式 · 双击任意处退出约束设置 · Delete 删钉'
      : '双击画布召唤钉 · 长按约束钉进入多钉模式 · Delete 删钉';
  }
  var sigVer = $('sig-ver');
  if (sigVer) sigVer.textContent = 'ver ' + VER;   // 版号只在这一个地方出现
} catch (eMark) {}
selfCheck();
purgeOldPresets();  // 旧预设（含已撤掉的 mid/end 模式）一次性清空，留痕在临时目录日志
document.addEventListener('keydown', function (e) {
  if (!e) return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { try { apply(); } catch (e2) { logErr('ctrl-enter', e2); } }
  if ((e.key === 'r' || e.key === 'R') && (e.ctrlKey || e.metaKey)) { try { refRefresh(); } catch (e3) { logErr('ctrl-r', e3); } }
});
seedDemo(); trace('seeded');
if ((location.search || '').indexOf('ref') >= 0 && !st.ref) { seedFakeRef(); trace('fake-ref'); }
layout(); trace('layout ' + (view ? (view.w + 'x' + view.h + ' scale=' + view.scale.toFixed(4)) : 'none'));
draw(); trace('draw');
renderPresets(); trace('presets:rendered');
syncUI(); trace('syncUI');
if (st.openDrawer) { document.body.classList.add('drawer-open'); }
if (st._autoclick) setTimeout(function () {
  var b = document.querySelector('[data-v="' + st._autoclick + '"]');
  if (b) { b.click(); } else { showFatal('找不到按钮 data-v=' + st._autoclick); }
}, 30);
trace('host:loading');
loadHost(function () { trace('host:evaled'); loadDoc(true); setTimeout(function () { loadDoc(false); }, 400); });

document.addEventListener('click', function (e) {
  var b = e.target.closest ? e.target.closest('button') : null;
  trace('click ' + (b ? (b.id || b.getAttribute('data-v') || (b.textContent || '').trim().slice(0, 10)) : '(非按钮)'));
}, true);

// 点版本号显示轨迹（排查用，不给用户做功能）
if ($('upd-msg')) {
  $('upd-msg').addEventListener('click', function () {
    showFatal('启动轨迹\n' + TRACE.join('\n'));
  });
}

// 暴露给调试
window.__bs = { st: st, draw: draw, syncUI: syncUI, solve: S.solve, makeOpt: makeOpt,
  tailTurn: tailTurn, cutScan: cutScan, autoCut: autoCut,
  pinFromRel: pinFromRel, pinToRel: pinToRel, syncPin: syncPin, setPinAt: setPinAt,
  setPinKind: setPinKind, d2s: d2s, s2d: s2d, centerHit: centerHit,
  pinLinked: pinLinked, togglePinLink: togglePinLink, refreshPinList: refreshPinList,
  switchPinIdx: switchPinIdx, enterAdjust: enterAdjust, loadPinKind: loadPinKind,
  outerPt: outerPt, outerPts: outerPts, inShell: inShell, gripPts: gripPts, applyGrip: applyGrip,
  distToArms: distToArms, enterAdjust: enterAdjust, exitAdjust: exitAdjust,
  curParams: curParams, loadPreset: loadPreset, dirtyNow: dirtyNow,
  tmpArms: function () { return TMP.arms; }, tmpSol: function () { return TMP.sol; },
  buildSnap: buildSnap, snapPt: snapPt, snapPool: function () { return SNAP; }, setPinAt: setPinAt,
  setRef: function (r) { st.ref = r; buildSnap(); },
  tmpShell: function () { return shellR; },
  fitView: fitView,
  viewW: function () { return view.w; }, viewH: function () { return view.h; },
  zoom: function () { return view.zoom; },
  switchPinIdx: switchPinIdx, pinsForSolve: pinsForSolve, clonePin: clonePin, setC2: setC2, c2OffAbs: c2OffAbs,
  pinHandlePt: pinHandlePt, pinDocPt: pinDocPt, armPoint: armPoint,
  invArmPoint: invArmPoint, hitAnyPin: hitAnyPin,
  setPinIdx: function (k) { st.pinIdx = k; loadActivePin(); },
  holdPending: function () { return !!holdPress; },
  dragMode: function () { return drag ? drag.mode : null; } };
})();
