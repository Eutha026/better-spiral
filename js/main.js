/*! 更好的螺旋 · 面板逻辑（CEP / 浏览器两用；无宿主时降级为纯预览） */
(function () {
'use strict';

var VER = '1.0.0';
var DBG = true;   // 测试期调试面板总开关：正式版改 false 即整块关闭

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
// 调试覆盖层三态：1=缩略 2=全量 0=关（用户 2026-12-12 定：一缩略、二全量、三关掉；默认全量）
var DEVL = (function () {
  try {
    // 0.99.0：发布版调试层默认关闭（用户 2026-12-13「全默认」）。
    // 老机器上存过 1/2 的，升级到本版时强制归零一次，之后仍尊重热键切换。
    if (localStorage.getItem('bs.devl.mig') !== '1') {
      localStorage.setItem('bs.devl.mig', '1');
      localStorage.setItem('bs.devl', '0');
      return 0;
    }
    var v = localStorage.getItem('bs.devl');
    if (v === null || v === '') return 0;
    var n = parseInt(v, 10);
    return (n === 0 || n === 1 || n === 2) ? n : 0;
  } catch (e) { return 0; }
})();
function devSave() { try { localStorage.setItem('bs.devl', String(DEVL)); } catch (e) { } }
function devCycle() {
  DEVL = (DEVL === 1) ? 2 : (DEVL === 2 ? 0 : 1);
  devSave();
  // 0.9.24：档位归零时 paintDev 不再被调用，显隐必须在这里补一刀
  var b = $('dbg-copy');
  if (b) b.style.display = (DEVL === 2) ? 'block' : 'none';
  // 0.99.0：body.dev 只由这里切换；状态行等「调试类」元素靠它显隐
  document.body.classList.toggle('dev', DEVL > 0);
  draw();
}
/** 0.9.23：把当前所有关键量按**全精度原文**倒出来（不四舍五入、不省略、不筛选）。
 *  画布上的调试层为了看得下只能取整，这一份是给排查用的原始值。 */
function dbgDump() {
  var L = [], n = Math.max(1, Math.round(st.arms || 1));
  var f = function (v) { return (v == null) ? '\u2400' : String(v); };
  var pt = function (o) { return o ? (f(o.x) + ',' + f(o.y)) : '\u2400'; };
  L.push('VER=' + VER + ' DEVL=' + DEVL);
  L.push('arms=' + n + ' multi=' + (!!st.multi) + ' pinIdx=' + st.pinIdx + ' kind=' + kindAt(st.pinIdx)
       + ' cutFrac=' + f(st.cutFrac) + ' pinMode=' + f(st.pinMode));
  L.push('center=' + pt(st.center) + ' rEnd=' + f(st.rEnd) + ' thetaV=' + f(st.thetaV)
       + ' turns=' + f(st.turns) + ' mirror=' + f(st.mirror));
  L.push('pin=' + pt(pinDocPt(st.pinIdx)) + ' handle=' + pt(handleDoc(st.pinIdx)));
  if (st.pins) {
    for (var k = 0; k < n; k++) {
      var q = st.pins[k];
      if (!q) { L.push('S#' + (k + 1) + ' \u2400'); continue; }
      L.push('S#' + (k + 1) + ' pin=' + pt(q.pin) + ' handle=' + pt(q.handle)
           + ' linked=' + f(q.linked) + ' kind=' + f(q.kind)
           + ((q.linked && k !== 0) ? ' SAME' : ''));
    }
  }
  var sg = TMP.sol && TMP.sol.pins;
  if (sg) {
    for (var m = 0; m < sg.length; m++) {
      var pm = sg[m];
      if (!pm) { L.push('O#' + (m + 1) + ' \u2400'); continue; }
      var dr = (pm.C2 && m < n) ? armPoint(pm.C2, m, n, { thetaV: st.thetaV }) : null;
      L.push('O#' + (m + 1) + ' P=' + pt(pm.P) + ' E=' + pt(pm.E) + ' C2=' + pt(pm.C2)
           + ' drawn=' + pt(dr));
    }
  }
  return L.join('\n');
}
/** 复制到剪贴板：CEP 里 navigator.clipboard 不一定可用，退回 textarea + execCommand */
function dbgCopy() {
  var t = dbgDump(), okc = false;
  try {
    var ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    okc = document.execCommand('copy');
    document.body.removeChild(ta);
  } catch (e1) { }
  try { if (!okc && navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t); okc = true; } } catch (e2) { }
  var b = $('dbg-copy');
  if (b) {
    b.textContent = okc ? '\u2713' : '\u2717';
    clearTimeout(dbgCopy._t);
    dbgCopy._t = setTimeout(function () { b.textContent = '\u29c9'; }, 900);
  }
  if (!okc) { try { console.log(t); } catch (e3) { } }
  return okc;
}
var st = {
  ref: null, refOn: true,          // 参考选区（锚点+骨架），纯面板侧，不进文档
  family: 'arch', turns: 3, growth: GOLDEN, arms: 3, density: 8,
  mirror: false, ccw: true,
  center: null, rEnd: null, thetaV: null,
  pinMode: 'none', cutFrac: 0.2,
  pins: [], pinIdx: 0,              // 每条臂一份深拷贝（文档坐标的钉 + 手柄 + kind/linked）
  multi: false,                     // 0.5.5 多钉模式：长按第一颗钉之前一律 false，界面与求解都按单钉走
  // 调节态：为 true 时，预览里的任何点击都算「调钉」，不再改圆心/大小
  adjust: false, grip: null,
  c2Axis: null,                  // 本次拖拽的锁定轴（第一次移动时捕获，之后不变）
  ctrlNow: false,                // 拖拽时是否按着 Ctrl（临时自由）
  pick: null,               // 'pin' | null
  editing: null,            // 当前预设（对象引用）
  pendingPins: null         // 预设只存了本体参数：等 center/rEnd 就绪后再落钉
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
  var pd = pinDocPt(st.pinIdx);
  if (pd) out.push(pd);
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
/* 0.10.0-a1（单一真值）：一枚钉在数据里只有一份：
     st.pins[k] = { pin:{x,y}, handle:{x,y}|null, kind:'rel'|'abs', linked:bool }
   pin / handle 一律是**文档坐标**；喂核前用 toArm0 退到臂 0 局部，读回用 toDoc 展开。
   相对 / 绝对只决定一件事：setBody() 改本体时，这颗钉（连同手柄）参不参与刚体变换。
   旧模型里 st.pin / st.pinRel / st.pinAbs / st.pinKind / st.c2Abs / st.c2Off /
   st.c2Rel / st.c2OffR / st.c2OffTh / st.c2 与 pins[k] 里的同名镜像全部删除。 */
var PINCOL = ['#7ee787', '#79c0ff', '#ffb454', '#ff7eb6', '#d2a8ff', '#56d4dd', '#f0883e', '#a5d6ff'];

function armCount() { return Math.max(1, Math.round(st.arms || 1)); }
function toArm0(p, k) { // 文档 → 臂 k 的局部（喂核用）
  if (!p) return null;
  if (!st.multi || !st.center || !(k > 0)) return { x: p.x, y: p.y };
  return invArmPoint(p, k, armCount(), { thetaV: st.thetaV });
}
function toDoc(p, k) { // 臂 k 的局部 → 文档（读核用）
  if (!p) return null;
  if (!st.multi || !st.center || !(k > 0)) return { x: p.x, y: p.y };
  return armPoint(p, k, armCount(), { thetaV: st.thetaV });
}

function blankPin() {
  return { pin: { x: 0, y: 0 }, handle: null, kind: 'rel', linked: true, cutFrac: null };
}
function clonePin(p) {
  p = p || blankPin();
  return { pin: p.pin ? { x: p.pin.x, y: p.pin.y } : { x: 0, y: 0 },
           handle: p.handle ? { x: p.handle.x, y: p.handle.y } : null,
           kind: p.kind === 'abs' ? 'abs' : 'rel',
           linked: p.linked !== false,
           cutFrac: (p.cutFrac == null ? null : +p.cutFrac) };
}
/** 每臂一份深拷贝。单钉模式只留一颗；多钉模式补到 armCount() 颗，
 *  新增臂按臂 0 的钉（相对本体）展开 —— 绝不共用对象。 */
function ensurePins() {
  var n = (st.multi && st.pinMode === 'tag') ? armCount() : 1;
  if (!Array.isArray(st.pins)) st.pins = [];
  if (!st.pins.length) st.pins = [blankPin()];
  var src = st.pins[0];
  // 臂 0 局部：源钉可能已经是第 k 臂的文档坐标，但 pins[0] 永远是臂 0 的那一颗
  var L0 = toArm0(src.pin, 0);
  var H0 = src.handle ? toArm0(src.handle, 0) : null;
  if (st.pins.length > n) st.pins.length = n;
  while (st.pins.length < n) {
    var k = st.pins.length;
    var q = clonePin(src);
    q.pin = toDoc(L0, k);
    q.handle = H0 ? toDoc(H0, k) : null;
    q.linked = true;
    st.pins.push(q);
  }
  if (st.pinIdx >= st.pins.length) st.pinIdx = 0;
  return st.pins;
}

/** 切这颗钉的性质（多钉时联动臂一起切）。只改 kind，不碰任何坐标 ——
 *  「切绝对手柄不跳」靠的就是这条：kind 只影响以后 setBody 怎么对待它。 */
function setPinKind(kind, k) {
  kind = kind === 'abs' ? 'abs' : 'rel';
  var i = (k == null) ? (st.pinIdx || 0) : k;
  var p = st.pins && st.pins[i];
  if (!p) return;
  if (p.linked) {
    for (var j = 0; j < st.pins.length; j++) {
      if (st.pins[j] && st.pins[j].linked) st.pins[j].kind = kind;
    }
  } else {
    p.kind = kind;
  }
  syncUI();
}
function kindAt(k) {
  var p = st.pins && st.pins[k];
  return (p && p.kind === 'abs') ? 'abs' : 'rel';
}

/** 拖当前这颗钉：钉与手柄整对平移；联动臂在各自的臂局部里平移同一个 Δ。 */
function moveActivePin(P) {
  if (!P) return;
  var k = st.pinIdx || 0;
  if (!st.pins || !st.pins[k]) { ensurePins(); }
  var p = st.pins[k];
  if (!p) return;
  var old = p.pin ? { x: p.pin.x, y: p.pin.y } : { x: P.x, y: P.y };
  var oldH = p.handle ? { x: p.handle.x, y: p.handle.y } : null;
  // 0.10.9（回退 0.10.8）：旋转对称组里，第 j 颗走的是「本组被拖那颗的位移在自己的局部系里
  // 的同一段」，也就是文档坐标里各走各的方向 —— 全体朝同一方向平移就不是旋转对称了（用户 m23444）。
  var n = armCount();
  var dLX = P.x - old.x, dLY = P.y - old.y;
  if (st.multi && st.center && k > 0) {
    var a0 = invArmPoint(old, k, n, { thetaV: st.thetaV });
    var a1 = invArmPoint(P, k, n, { thetaV: st.thetaV });
    dLX = a1.x - a0.x; dLY = a1.y - a0.y;
  }
  if (st.multi && p.linked) {
    for (var j = 0; j < st.pins.length; j++) {
      if (j === k) continue;
      var q = st.pins[j];
      if (!q || !q.linked || !q.pin) continue;
      var lq = invArmPoint(q.pin, j, n, { thetaV: st.thetaV });
      q.pin = armPoint({ x: lq.x + dLX, y: lq.y + dLY }, j, n, { thetaV: st.thetaV });
      if (q.handle) {
        var hq = invArmPoint(q.handle, j, n, { thetaV: st.thetaV });
        q.handle = armPoint({ x: hq.x + dLX, y: hq.y + dLY }, j, n, { thetaV: st.thetaV });
      }
    }
  }
  p.pin = { x: P.x, y: P.y };
  if (oldH) p.handle = { x: oldH.x + (P.x - old.x), y: oldH.y + (P.y - old.y) };
}

/** 解一次当前状态（不写 TMP、不画）；给落钉时的切线对齐用。 */
function solveNow() {
  var o = makeOpt();
  if (!o) return null;
  try { return S.solve(o); } catch (e) { return null; }
}
/** 吸在参考曲线上：尾巴在钉处沿切线（核保证 G1），这里只把 C2 摆到 -切线 方向，长度不变。 */
function alignC2(tan) {
  if (!tan || st.pinMode !== 'tag' || !st.pins) return;
  var k = st.pinIdx || 0, p = st.pins[k];
  if (!p) return;
  var sol = solveNow(), tg = sol && ((sol.pins && sol.pins[k]) || sol.pin);
  if (!tg || tg.mode !== 'tag' || !(tg.d > 1e-9)) return;
  var len = p.handle ? Math.hypot(p.handle.x - p.pin.x, p.handle.y - p.pin.y) : tg.d / 3;
  var tl = Math.hypot(tan.x, tan.y);
  if (!(tl > 1e-12)) { alignC2Chord(); return; }
  // 0.10.2：切线方向是**文档坐标**里的方向，而 tg.P 是臂 0 局部坐标。
  // 旧写法把两者拼成一个点再交给 toDoc，方向被 toDoc 按臂角又转了一次——实测第 2/3 臂各偏 60°
  // （用户给的站位：参考圆顶锚点切线水平，第 1 臂 180°、第 2 臂 −60°、第 3 臂 +60°）。
  // 正确做法：先把钉换算到文档坐标，再在文档坐标里沿切线放倒手柄。
  var Pd = toDoc(tg.P, k);
  p.handle = { x: Pd.x - tan.x / tl * len, y: Pd.y - tan.y / tl * len };
}
/** 没有切线（尖角/中心）：手柄沿弦方向，长度不变。 */
function alignC2Chord() {
  if (st.pinMode !== 'tag' || !st.pins) return;
  var k = st.pinIdx || 0, p = st.pins[k];
  if (!p) return;
  var sol = solveNow(), tg = sol && ((sol.pins && sol.pins[k]) || sol.pin);
  if (!tg || tg.mode !== 'tag' || !(tg.d > 1e-9)) return;
  var len = p.handle ? Math.hypot(p.handle.x - p.pin.x, p.handle.y - p.pin.y) : tg.d / 3;
  var ux = (tg.E.x - tg.P.x) / tg.d, uy = (tg.E.y - tg.P.y) / tg.d;
  p.handle = toDoc({ x: tg.P.x + ux * len, y: tg.P.y + uy * len }, k);
}
/** 双击重合点：长度复位到 d/3，方向取当前切线。 */
function resetC2() {
  if (!st.pins || !st.pins[st.pinIdx || 0]) return;
  var k = st.pinIdx || 0, p = st.pins[k];
  var sol = solveNow(), tg = sol && ((sol.pins && sol.pins[k]) || sol.pin);
  if (!tg || tg.mode !== 'tag' || !(tg.d > 1e-9)) return;
  var len = tg.d / 3;
  var tx = tg.tanE ? tg.tanE.x : 0, ty = tg.tanE ? tg.tanE.y : 0;
  var tl = Math.hypot(tx, ty);
  if (!(tl > 1e-12)) { tx = (tg.E.x - tg.P.x) / tg.d; ty = (tg.E.y - tg.P.y) / tg.d; tl = 1; }
  p.handle = toDoc({ x: tg.P.x - tx / tl * len, y: tg.P.y - ty / tl * len }, k);
  toast('手柄长度已复位成 1/3');
  syncUI(); draw();
}

/** 用户落钉/拖钉：先吸参考，再把整颗钉（和它的手柄）搬过去。 */
  function setPinAt(P) {
    if (!P) return;
    st.pendingPins = null;   // 手动落钉/拖钉优先于「还没拖出大小」的预设
    var sn = snapPt(P);
  if (sn) P = { x: sn.x, y: sn.y };
  if (!Array.isArray(st.pins) || !st.pins.length) {
    st.pins = [blankPin()]; st.pinIdx = 0;
  }
  ensurePins();
  if (sn) setPinKind('abs');
  moveActivePin(P);
  st.lastSnap = sn ? { x: sn.x, y: sn.y, kind: sn.kind } : null;
  if (sn) {
    var hasTan = !!(sn.tangent && Math.hypot(sn.tangent.x, sn.tangent.y) > 1e-9);
    if (hasTan) alignC2(sn.tangent); else alignC2Chord();
  }
}

/** 当前这颗（或第 k 颗）的手柄，文档坐标；没画过时退回核解出来的 C2，再不行退回钉。 */
function handleDoc(k) {
  k = (k == null) ? (st.pinIdx || 0) : k;
  var p = st.pins && st.pins[k];
  if (!p) return null;
  if (p.handle) return { x: p.handle.x, y: p.handle.y };
  var sol = TMP.sol;
  var tg = sol && (st.multi && sol.pins ? sol.pins[k] : sol.pin);
  if (tg && tg.C2) return toDoc(tg.C2, k);
  return p.pin ? { x: p.pin.x, y: p.pin.y } : null;
}
/** 手柄唯一写入口：直接存文档坐标。 */
function setHandleDoc(P, k) {
  if (!P) return;
  k = (k == null) ? (st.pinIdx || 0) : k;
  if (!st.pins || !st.pins[k]) return;
  st.pins[k].handle = { x: P.x, y: P.y };
}
function setC2(P) { setHandleDoc(P); }

/** 第 k 条臂的钉（文档坐标）。bug3：不再从 sol 退，直接读自己那份数据。 */
function pinDocPt(k) {
  var p = st.pins && st.pins[k];
  return (p && p.pin) ? { x: p.pin.x, y: p.pin.y } : null;
}
/** 第 k 条臂的抓手：相对钉 = 钉本身；绝对钉 = 切点 E。bug1：看这颗自己的 kind。 */
function pinHandlePt(k) {
  var p = st.pins && st.pins[k];
  if (!p || !p.pin) return null;
  var sol = TMP.sol;
  var tg = sol && (st.multi && sol.pins ? sol.pins[k] : sol.pin);
  if (!tg || tg.mode !== 'tag') return { x: p.pin.x, y: p.pin.y };
  if (p.kind === 'abs') return st.multi ? toDoc(tg.E, k) : { x: tg.E.x, y: tg.E.y };
  return { x: p.pin.x, y: p.pin.y };
}
/** 调节态：点到哪条臂的钉（-1 = 没点到）。 */
function hitAnyPin(d) {
  var n = armCount();
  if (!st.multi) n = 1;
  var tol = 10 / ((view.scale || 1) * (view.zoom || 1));
  for (var k = 0; k < n; k++) {
    var q = pinDocPt(k);
    if (q && Math.hypot(d.x - q.x, d.y - q.y) <= tol) return k;
  }
  return -1;
}
function pinDocNow() {
  var p = st.pins && st.pins[st.pinIdx || 0];
  return p && p.pin ? { x: p.pin.x, y: p.pin.y } : null;
}

/** 切臂：只改指针，一个坐标都不换算 —— 切主钉不再跳。 */
function switchPinIdx(k) {
  if (!(k >= 0 && k < st.pins.length)) return;
  if (k === st.pinIdx) return;
  st.pinIdx = k;
  st.c2Axis = null;
  syncUI(); draw();
}

function allPinsLinked() {
  if (!st.multi || !Array.isArray(st.pins) || st.pins.length < 2) return false;
  for (var k = 0; k < st.pins.length; k++) {
    if (!st.pins[k] || st.pins[k].linked !== true) return false;
  }
  return true;
}
/** 退出多钉：只留当前这颗，位置与手柄取它此刻的文档坐标（退出瞬间画面不动）。 */
function exitMultiPin() {
  if (!st.multi) return false;
  var k = st.pinIdx || 0;
  var p = st.pins[k] || st.pins[0];
  var docP = pinDocPt(k);
  var docH = handleDoc(k);
  var one = blankPin();
  if (docP) one.pin = { x: docP.x, y: docP.y };
  if (docH) one.handle = { x: docH.x, y: docH.y };
  one.kind = p ? (p.kind === 'abs' ? 'abs' : 'rel') : 'rel';
  one.linked = true;
  st.multi = false;
  st.pinIdx = 0;
  st.pins = [one];
  syncUI(); draw();
  toast('已回到单钉');
  return true;
}
function pinLinked(k) {
  var p = st.pins && st.pins[k];
  return !!(p && p.linked);
}
/** 这颗钉当前生效的脱钉点比例：独立钉读自己那份，对称组读全局那份。 */
function pinCut(p) {
  if (p && p.linked === false && p.cutFrac != null && isFinite(p.cutFrac)) return +p.cutFrac;
  return (st.cutFrac == null ? 0.2 : +st.cutFrac);
}
/** 长按 = 拆开这颗钉 / 再长按 = 装回对称组。只改 linked 标记与这一颗的坐标。 */
function togglePinLink(k) {
  var n = armCount();
  if (!st.multi) {
    st.pinIdx = (k >= 0 && k < n) ? k : 0;
    st.multi = true;
    ensurePins();
    var p0 = st.pins[st.pinIdx];
    if (p0) { p0.linked = false; p0.cutFrac = pinCut(p0); }   // 拆开那一刻形态不跳
    syncUI(); draw();
    toast('第 ' + (st.pinIdx + 1) + ' 颗钉已独立，从现在起只动它自己', 3200);
    return false;
  }
  ensurePins();
  if (!(k >= 0 && k < st.pins.length)) return null;
  var p = st.pins[k];
  if (p.linked) {
    p.cutFrac = pinCut(p);               // 先继承再拆，免得掉回 0.2
    p.linked = false;      // 每臂本来就是深拷贝，拆开不需要复制对象
    syncUI(); draw();
    toast('第 ' + (k + 1) + ' 颗钉已拆开，从现在起只动它自己', 3200);
    return false;
  }
  // 装回对称组：只改 linked 标记；坐标留在原地，之后跟随主钉一起动
  p.linked = true;
  if (allPinsLinked()) { exitMultiPin(); return true; }
  syncUI(); draw();
  toast('第 ' + (k + 1) + ' 颗钉已装回对称组', 3200);
  return true;
}
function deletePinAction() {
  if (st.multi && st.pins.length > 1 && !pinLinked(st.pinIdx)) {
    var kd = st.pinIdx;
    togglePinLink(kd);
    if (st.multi) toast('第 ' + (kd + 1) + ' 条已并回对称组');
    return;
  }
  st.pins = [];
  st.pinMode = 'none';
  st.multi = false;
  st.pinIdx = 0;
  st.pendingPins = null;
  exitAdjust();
  toast('已删除钉');
}

/* ---------------------------------------------------------------- 本体唯一入口
   半径 / 圈数 / 臂数 / 相位 / 镜像 / 圆心（以及曲线族、方向、放大率）只要变，
   一律走 setBody(next)。规则（用户 2026-12-12 定）：
     - 相对钉：记下 (ρ=|pin-center|/rEnd, θ=atan2(...)-thetaV) 与手柄偏移；
       换本体后按同一个 (ρ,θ) 放回；手柄偏移同比缩放后随钉一起转；
     - 绝对钉：pin/handle 一个数都不变。
   除此之外任何地方都不按 kind 分支。 */
function bodySnap() {
  return { center: st.center ? { x: st.center.x, y: st.center.y } : null,
           rEnd: st.rEnd, turns: st.turns, arms: st.arms, thetaV: st.thetaV,
           mirror: !!st.mirror, family: st.family, growth: st.growth, ccw: st.ccw };
}
function bodyInv(p, k, n, b) {
  if (!b.center || !p) return p ? { x: p.x, y: p.y } : null;
  if (b.mirror && n > 1 && (k % 2 === 1)) {
    var psi = (b.thetaV || 0) + Math.PI / n;
    var q = S.rotPoint(p, -TAU * (k - 1) / n, b.center.x, b.center.y);
    return S.mirrorPoint(q, psi, b.center.x, b.center.y);
  }
  return S.rotPoint(p, -TAU * k / n, b.center.x, b.center.y);
}
function bodyFwd(p, k, n, b) {
  if (!b.center || !p) return p ? { x: p.x, y: p.y } : null;
  if (b.mirror && n > 1 && (k % 2 === 1)) {
    var psi = (b.thetaV || 0) + Math.PI / n;
    var q = S.mirrorPoint(p, psi, b.center.x, b.center.y);
    return S.rotPoint(q, TAU * (k - 1) / n, b.center.x, b.center.y);
  }
  return S.rotPoint(p, TAU * k / n, b.center.x, b.center.y);
}
function setBody(next) {
  next = next || {};
  var old = bodySnap();
  var nOld = Math.max(1, Math.round(old.arms || 1));
  var rec = [];
  var hasBody = !!(old.center && old.rEnd > 1e-9);
  if (st.pins) {
    for (var k = 0; k < st.pins.length; k++) {
      var p = st.pins[k];
      if (!p || !p.pin) continue;
      if (p.kind === 'abs') {
        rec.push({ k: k, abs: true,
                   pin: { x: p.pin.x, y: p.pin.y },
                   handle: p.handle ? { x: p.handle.x, y: p.handle.y } : null });
        continue;
      }
      if (!hasBody) {
        rec.push({ k: k, keep: true,
                   pin: { x: p.pin.x, y: p.pin.y },
                   handle: p.handle ? { x: p.handle.x, y: p.handle.y } : null });
        continue;
      }
      var L = bodyInv(p.pin, k, nOld, old);
      var dx = L.x - old.center.x, dy = L.y - old.center.y;
      var hoff = null;
      if (p.handle) {
        var H = bodyInv(p.handle, k, nOld, old);
        hoff = { dx: H.x - L.x, dy: H.y - L.y };
      }
      rec.push({ k: k, abs: false, keep: false,
                 rho: Math.hypot(dx, dy) / old.rEnd,
                 th: Math.atan2(dy, dx) - (old.thetaV || 0),
                 hoff: hoff,
                 pin: { x: p.pin.x, y: p.pin.y },
                 handle: p.handle ? { x: p.handle.x, y: p.handle.y } : null });
    }
  }
  var keys = ['center', 'rEnd', 'turns', 'arms', 'thetaV', 'mirror', 'family', 'growth', 'ccw'];
  for (var i = 0; i < keys.length; i++) {
    if (Object.prototype.hasOwnProperty.call(next, keys[i])) st[keys[i]] = next[keys[i]];
  }
  st.center = st.center ? { x: st.center.x, y: st.center.y } : null;
  st.arms = Math.max(1, Math.round(st.arms || 1));
  var nNew = armCount();
  var newB = bodySnap();
  var newR = st.rEnd || 0, oldR = old.rEnd || 0;
  var kR = (oldR > 1e-9 && newR > 0) ? (newR / oldR) : 1;
  var dTh = (st.thetaV || 0) - (old.thetaV || 0);
  var cT = Math.cos(dTh), sT = Math.sin(dTh);
  for (var r = 0; r < rec.length; r++) {
    var e = rec[r];
    if (e.k >= st.pins.length) continue;
    var q = st.pins[e.k];
    if (!q) continue;
    if (e.abs || e.keep || !newB.center || !(newR > 1e-9)) {
      q.pin = { x: e.pin.x, y: e.pin.y };
      q.handle = e.handle ? { x: e.handle.x, y: e.handle.y } : null;
      continue;
    }
    var ang = e.th + (st.thetaV || 0);
    var Lp = { x: newB.center.x + e.rho * newR * Math.cos(ang),
               y: newB.center.y + e.rho * newR * Math.sin(ang) };
    q.pin = bodyFwd(Lp, e.k, nNew, newB);
    if (e.hoff) {
      var ox = e.hoff.dx * kR, oy = e.hoff.dy * kR;
      var nx = ox * cT - oy * sT, ny = ox * sT + oy * cT;
      q.handle = bodyFwd({ x: Lp.x + nx, y: Lp.y + ny }, e.k, nNew, newB);
    } else {
      q.handle = null;
    }
  }
  if (st.multi) ensurePins();
  else if (st.pins.length > 1) st.pins.length = 1;
  if (st.pinIdx >= st.pins.length) st.pinIdx = 0;
  if (st.pendingPins) materializePending();
  syncUI(); draw();
}

/** 预设只存「本体参数 + 每颗钉的极坐标」。等用户给了圆心/半径，再还原成文档坐标。 */
function materializePending() {
  if (!st.pendingPins || !st.pendingPins.length) return false;
  if (!st.center || !(st.rEnd > 0)) return false;
  var c = st.center, rr = st.rEnd, th = st.thetaV || 0;
  var list = st.pendingPins;
  st.pins = list.map(function (q) {
    var rho = Number(q.rho) || 0, theta = Number(q.theta) || 0;
    var a = th + theta * D2R;
    var P = { x: c.x + rho * rr * Math.cos(a), y: c.y + rho * rr * Math.sin(a) };
    var H = null;
    if (q.hrho != null && isFinite(q.hrho) && q.htheta != null && isFinite(q.htheta)) {
      var ha = th + Number(q.htheta) * D2R;
      H = { x: P.x + Number(q.hrho) * rr * Math.cos(ha),
            y: P.y + Number(q.hrho) * rr * Math.sin(ha) };
    }
    return { pin: P, handle: H, kind: q.kind === 'abs' ? 'abs' : 'rel', linked: !!q.linked,
             cutFrac: (q.cutFrac == null ? null : Number(q.cutFrac)) };
  });
  st.pinMode = 'tag';
  st.pinIdx = 0;
  st.multi = st.pins.length > 1;
  st.pendingPins = null;
  return true;
}

// ------------------------------------------------------------------ 参数 → 选项
/** 一条臂喂给核的输入：钉与手柄都退到臂 0 局部；cutFrac 全局一份。 */
function pinForSolve(k) {
  var p = st.pins && st.pins[k];
  if (!p || !p.pin) return null;
  var L = toArm0(p.pin, k);
  var H = p.handle ? toArm0(p.handle, k) : null;
  return { mode: 'tag', x: L.x, y: L.y,
           cutFrac: pinCut(p), c2Abs: H };
}
function pinsForSolve() {
  ensurePins();
  var n = armCount(), out = [];
  for (var k = 0; k < n; k++) out.push(pinForSolve(k));
  return out;
}
function makeOpt() {
  if (!st.center) return null;
  var rEnd = st.rEnd, thetaV = st.thetaV;
  if (!rEnd || rEnd < 0.5) return null;
  var hasTag = !!(st.pinMode === 'tag' && st.pins && st.pins.length);
  var multi = !!(st.multi && hasTag);
  var pins = multi ? pinsForSolve() : null;
  var idx = pins ? Math.min(st.pinIdx || 0, pins.length - 1) : 0;
  return {
    family: st.family, cx: st.center.x, cy: st.center.y,
    rEnd: rEnd, thetaV: thetaV, turns: st.turns, growth: st.growth,
    ccw: st.ccw, density: st.density, arms: st.arms, mirror: st.mirror,
    pin: pins ? pins[idx] : (hasTag ? pinForSolve(st.pinIdx || 0) : null),
    pins: pins, pinIdx: idx
  };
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
  var l = Math.hypot(x, y);
  // 0.5.50：直线段的手柄都压在端点上时（c1=p0、c2=p3），t=0/1 处导数恰好是 0，
  // 归一化后得到 (0,0) —— 它「存在但无意义」，调用方会当成合法切线用，手柄方向就按弦摆。
  // 这种情况退回「两端点连线」这个真正的切线方向。
  if (l < 1e-9) {
    var ex = s.p3.x - s.p0.x, ey = s.p3.y - s.p0.y, el = Math.hypot(ex, ey);
    if (el < 1e-12) return null;
    return { x: ex / el, y: ey / el };
  }
  return { x: x / l, y: y / l };
}
/** 最近点：锚点/中心优先（12px），其次曲线（先 24 点粗扫，再三分收紧） */
/** 只吸「中心」：拖圆心时用，不跳锚点也不跳曲线。 */
function snapCenter(p) {
  if (!SNAP) return null;
  var tol = 12 / ((view.scale || 1) * (view.zoom || 1)), best = null;
  for (var i = 0; i < SNAP.centers.length; i++) {
    var q = SNAP.centers[i];
    if (q.self) continue;
    var d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= tol && (!best || d < best.d)) best = { x: q.x, y: q.y, d: d, kind: '中心' };
  }
  return best;
}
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

// ------------------------------------------------------------------ 绘制
var TMP = { sol: null, arms: null, opt: null };
/** 第一次画出某颗钉时，把核给的 C2 落成它的 handle。之后 handle 就是唯一真值。 */
function backfillHandles(sol) {
  if (!sol || !Array.isArray(st.pins)) return;
  var arr = (st.multi && sol.pins) ? sol.pins : [sol.pin];
  for (var k = 0; k < st.pins.length; k++) {
    var p = st.pins[k];
    if (!p || p.handle) continue;
    var tg = arr[k] || (k === st.pinIdx ? sol.pin : null);
    if (tg && tg.mode === 'tag' && tg.C2) p.handle = toDoc(tg.C2, k);
  }
}
function draw() {
  try { return draw$.apply(this, arguments); }
  catch (e) { showFatal('draw 出错：' + briefErr(e)); }
}
function draw$() {
  var c = $('cv'), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, view.w, view.h);

  // 参考选区：暗灰细线 + 锚点小点，画在螺旋下面，保证「螺旋亮、参考暗」
  if (st.ref && st.refOn) drawRef(ctx);

  var o = makeOpt();
  TMP.opt = o;
  $('stage-hint').hidden = !!o;

  if (!o) {
    // 0.5.52：这一帧解不出东西（没圆心 / 半径 < 0.5），就绝不允许下面的绘制读到上一帧的解。
    // 不清的话 paintPin -> paintTagGrips 会按旧 TMP.sol 画出一个绿色方块，位置和当前状态无关。
    TMP.sol = null; TMP.arms = null;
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
  try { sol = S.solve(o); } catch (e) { console.error(e); return; }
  var arms = S.buildArms(sol, o);
  TMP.sol = sol; TMP.arms = arms;
  backfillHandles(sol);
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
  if (DEVL) paintDev(ctx);
  refreshApply();
}

/* ---- 调试覆盖层（默认全量；Ctrl+Shift+Alt+D：缩略 → 全量 → 关）
   规格见 AGENTS.md「坐标与状态」第七条：只列事实、分层固定、同值打 = 、null 画 ␀ */
function paintDev(ctx) {
  try {
    var _bc = $('dbg-copy');
    if (_bc) _bc.style.display = (DEVL === 2) ? 'block' : 'none';
    var n = Math.max(1, Math.round(st.arms || 1)), L = [];
    L.push('VER=' + VER + ' arms=' + n + ' multi=' + (!!st.multi) + ' pinIdx=' + st.pinIdx
         + ' kind=' + kindAt(st.pinIdx || 0) + ' cut=' + (st.cutFrac == null ? '-' : (+st.cutFrac).toFixed(3)));
    if (DEVL === 1) { devPaintLines(ctx, L); return; }
    var pv = function (v) { return (v == null) ? '\u2400' : v; };
    var fd = function (o, k) { return (o && o[k] != null) ? (Math.round(o[k].x) + ',' + Math.round(o[k].y)) : null; };
    var pp = null, cc = null;
    for (var k = 0; k < n; k++) {
      var q = st.pins && st.pins[k];
      var ps = fd(q, 'pin'), cs = fd(q, 'handle');
      L.push('S#' + (k + 1) + ' pin=' + pv(ps) + ((ps !== null && ps === pp) ? '=' : '')
           + ' c2=' + pv(cs) + ((cs !== null && cs === cc) ? '=' : '')
           + ' linked=' + (q ? !!q.linked : '?')
           + ((q && q.linked && k !== 0) ? ' SAME' : ''));
      if (ps !== null) pp = ps;
      if (cs !== null) cc = cs;
    }
    var sg = TMP.sol && TMP.sol.pins;
    if (sg) {
      var pe = null, pc = null;
      for (var m = 0; m < sg.length && m < n; m++) {
        var pm = sg[m];
        var es = (pm && pm.E) ? (Math.round(pm.E.x) + ',' + Math.round(pm.E.y)) : null;
        var c2s = (pm && pm.C2) ? (Math.round(pm.C2.x) + ',' + Math.round(pm.C2.y)) : null;
        L.push('O#' + (m + 1) + ' E=' + pv(es) + ((es !== null && es === pe) ? '=' : '')
             + ' C2=' + pv(c2s) + ((c2s !== null && c2s === pc) ? '=' : ''));
        if (es !== null) pe = es;
        if (c2s !== null) pc = c2s;
      }
    }
    devPaintLines(ctx, L);
  } catch (eD) { }
}
function devPaintLines(ctx, L) {
  ctx.save();
  ctx.font = '11px Consolas, monospace';
  ctx.textBaseline = 'top';
  var W = 0, i;
  for (i = 0; i < L.length; i++) W = Math.max(W, ctx.measureText(L[i]).width);
  ctx.fillStyle = 'rgba(0,0,0,.62)';
  ctx.fillRect(4, 4, W + 14, L.length * 15 + 8);
  ctx.fillStyle = '#ffd479';
  for (i = 0; i < L.length; i++) ctx.fillText(L[i], 11, 8 + i * 15);
  ctx.restore();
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
/**
 * 0.5.74（用户 2026-12-12：「评分要覆盖整条可见曲线，不是只给尾巴打分」）
 * 对一条臂的全部锚点（含末端那颗钉的 in 手柄）做曲率积分，返回归一化后的
 * 曲率变化（EMV，越小越顺）与曲率能量。与 tailEnergy 同一套离散公式，
 * 区别只在于采样范围：这里从螺线起点一直算到尾端。
 */
function curveEmv(anchors) {
  if (!anchors || anchors.length < 2) return { emv: 0, e2: 0, L: 0 };
  var N = 0, segs = [];
  for (var i = 0; i < anchors.length - 1; i++) {
    var a = anchors[i], c = anchors[i + 1];
    segs.push({ a: a, c: c,
      p1: { x: a.x + (a.outX || 0), y: a.y + (a.outY || 0) },
      p2: { x: c.x + (c.inX || 0), y: c.y + (c.inY || 0) } });
    N++;
  }
  var M = Math.max(8, Math.round(96 / Math.max(1, N)));
  var px = 0, py = 0, pk = null, first = true, len = 0, e2 = 0, emv = 0;
  for (var s2i = 0; s2i < N; s2i++) {
    var S2 = segs[s2i];
    for (var j = (s2i ? 1 : 0); j <= M; j++) {
      var t = j / M, u = 1 - t;
      var p0 = S2.a, p1 = S2.p1, p2 = S2.p2, p3 = S2.c;
      var x = u*u*u*p0.x + 3*u*u*t*p1.x + 3*u*t*t*p2.x + t*t*t*p3.x;
      var y = u*u*u*p0.y + 3*u*u*t*p1.y + 3*u*t*t*p2.y + t*t*t*p3.y;
      var dx = 3*u*u*(p1.x-p0.x) + 6*u*t*(p2.x-p1.x) + 3*t*t*(p3.x-p2.x);
      var dy = 3*u*u*(p1.y-p0.y) + 6*u*t*(p2.y-p1.y) + 3*t*t*(p3.y-p2.y);
      var ax = 6*u*(p2.x-2*p1.x+p0.x) + 6*t*(p3.x-2*p2.x+p1.x);
      var ay = 6*u*(p2.y-2*p1.y+p0.y) + 6*t*(p3.y-2*p2.y+p1.y);
      var sp = Math.sqrt(dx*dx+dy*dy) || 1e-9;
      var k = (dx*ay - dy*ax) / (sp*sp*sp);
      if (!first) {
        var ds = Math.sqrt((x-px)*(x-px) + (y-py)*(y-py));
        len += ds; e2 += k*k*ds;
        if (pk !== null && ds > 1e-9) { var dk = (k-pk)/ds; emv += dk*dk*ds; }
      }
      px = x; py = y; pk = k; first = false;
    }
  }
  return { emv: emv * len * len * len, e2: e2 * len, L: len };
}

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

/** 0.5.60：尾巴穿过螺线本体的次数（用户：「整体要读成一条线」，穿模就是断） */
function tailCross(tg, arms) {
  if (!arms || !arms.length) return 0;
  var N = 40, P = [];
  for (var i = 0; i <= N; i++) {
    var t = i / N, u = 1 - t;
    P.push({ x: u * u * u * tg.E.x + 3 * u * u * t * tg.C1.x + 3 * u * t * t * tg.C2.x + t * t * t * tg.P.x,
             y: u * u * u * tg.E.y + 3 * u * u * t * tg.C1.y + 3 * u * t * t * tg.C2.y + t * t * t * tg.P.y });
  }
  function seg(a, b2, c, d) {
    var r1 = (b2.x - a.x) * (c.y - a.y) - (b2.y - a.y) * (c.x - a.x);
    var r2 = (b2.x - a.x) * (d.y - a.y) - (b2.y - a.y) * (d.x - a.x);
    var r3 = (d.x - c.x) * (a.y - c.y) - (d.y - c.y) * (a.x - c.x);
    var r4 = (d.x - c.x) * (b2.y - c.y) - (d.y - c.y) * (b2.x - c.x);
    return ((r1 > 0) !== (r2 > 0)) && ((r3 > 0) !== (r4 > 0));
  }
  var cnt = 0;
  for (var ai = 0; ai < arms.length; ai++) {
    var pts = arms[ai] && arms[ai].points; if (!pts || pts.length < 2) continue;
    for (var j = 1; j < pts.length - 1; j++) {
      for (var m = 4; m < P.length - 1; m++) {   // 跳过接头附近的前 10%
        if (seg(P[m], P[m + 1], pts[j - 1], pts[j])) { cnt++; m = P.length; }
      }
    }
  }
  return cnt;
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
  // 把「你此刻的手柄」原样带进每个候选（核吃臂 0 局部坐标），选完也不会去改它。
  var curH = handleDoc(idx);
  var curH0 = curH ? toArm0(curH, idx) : null;
  for (var i = 0; i <= N; i++) {
    var cf = cfMin + (cfMax - cfMin) * i / N;
    var o2 = makeOpt();
    if (!o2) break;   // 合并态没有 o2.pins，不能拿它当退出条件（那会一扫都不扫）
    var cand = { mode: 'tag', x: base.x, y: base.y, cutFrac: cf };
    if (curH0) cand.c2Abs = { x: curH0.x, y: curH0.y };
    else cand.c2 = { k: 1 / 3, ang: 0 };
    o2.pinIdx = idx;
    o2.pin = cand;
    if (o2.pins && o2.pins.length) o2.pins[idx] = cand;
    var s2 = null;
    try { s2 = S.solve(o2); } catch (e) { continue; }
    var tg = (s2.pins && s2.pins[idx]) || s2.pin;
    if (!tg || tg.mode !== 'tag' || !tg.C1 || !tg.C2) continue;
    var en = tailEnergy(tg);
    // 0.5.74：整条可见曲线也要打分（只看尾巴会偏爱"最短尾巴"，残端就露出来了）
    var enW = null;
    try { enW = curveEmv((s2.arms && s2.arms[idx]) || s2.arms[0]); } catch (eWW) { enW = null; }
    var cr = tailCross(tg, s2.arms);
    rows.push({ cf: Math.round(cf * 1e4) / 1e4,
                emv: en.emv, e2: en.e2, L: en.L, cross: cr,
                score: (enW && enW.emv > 0 ? enW.emv : en.emv) * (1 + 3 * cr),
                emvW: enW ? enW.emv : null,
                turn: Math.round(tailTurn(tg) * 100) / 100 });
  }
  if (!rows.length) return { ok: false, why: 'no-sol', rows: rows, idx: idx };
  // 取曲率变化最小；平局（核在末端钳过 cutFrac，2%–14% 常常是同一条曲线）
  // 时取离当前脱钉点最近的，避免同样的形状被选到区间另一头。
  var minE = Infinity;
  for (var k2 = 0; k2 < rows.length; k2++) if (rows[k2].score < minE) minE = rows[k2].score;
  var tied = rows.filter(function (r) { return r.score <= minE * (1 + 1e-6) + 1e-12; });
  var cur = st.cutFrac || 0.2;
  // 0.5.73（用户 2026-12-12 对照图 1/图 2）：**同一档分数里取更靠后的脱钉点**。
  // 观感上「尾巴是螺线的自然延伸」比「尾巴最短」更接近用户要的，而 EMV 只给尾巴打分、
  // 看不见残端，于是它总把 cf 压到下限附近。这里在「不差于最优 8%」的候选里取 cf 最大者。
  var tol = rows.filter(function (r) { return r.score <= minE * 1.08 + 1e-12; });
  if (!tol.length) tol = tied;
  tol.sort(function (a, b) { return b.cf - a.cf; });
  best = tol[0];
  return { ok: true, cf: best.cf, emv: best.emv, e2: best.e2, L: best.L,
           turn: best.turn, minEmv: minE, rows: rows, idx: idx };
}

/** 按钮：按一次修一次；没有达标解就报失败，不勉强给一个绕圈的 */
function autoCut(silent) {
  var r = cutScan();
  if (!silent) {
    if (r.why === 'no-spiral') { toast('先画出螺线'); return r; }
    if (r.why === 'no-pin') { toast('先双击画布召唤钉'); return r; }
  }
  if (!r.ok) {
    if (!silent) toast('这个情况下算不出脱钉点，先把螺线画出来或召唤钉', 3600);
    return r;
  }
  // 只改脱钉点。手柄是独立的文档坐标，不随 E 走 —— 判据是「用你这根手柄，哪里最顺」。
  st.cutFrac = r.cf;
  draw();
  if (!silent) {
    toast('脱钉点已更新 · 共试 ' + r.rows.length + ' 处', 2600);
  }
  return r;
}

/**
 * 0.10.13 全部选点：遍历每一条臂，各跑一次上面的 autoCut。
 * 顺序按臂号 1→n，联动组的结果就是最后处理的那一颗（用户 2026-12-13 定，写进 STATUS 免得当 bug 修）。
 * 每臂的分数都写进自己那份数据（独立臂写 pins[k].cutFrac，联动臂写共用的 st.cutFrac）。
 */
function autoCutAll() {
  if (!st.multi || !Array.isArray(st.pins) || st.pins.length < 2) return null;
  var keep = st.pinIdx || 0, n = st.pins.length, done = 0, last = null, t0 = Date.now();
  for (var k = 0; k < n; k++) {
    if (k !== st.pinIdx) switchPinIdx(k); else draw();
    var r = autoCut(true);
    if (!r || !r.ok) continue;
    var p = st.pins[k];
    if (p && p.linked === false) p.cutFrac = r.cf; else st.cutFrac = r.cf;
    done++; last = r;
  }
  if (keep !== st.pinIdx) switchPinIdx(keep);
  draw();
  toast('全部选点：' + done + '/' + n + ' 条臂各选了一次' +
        (last ? ' · 最后一次 ' + (Math.round(last.cf * 1000) / 10) + '%' : '') +
        ' · ' + (Date.now() - t0) + ' ms', 4000);
  return { done: done, n: n, last: last, ms: Date.now() - t0 };
}

/* ---------------- 0.5.3 多钉：初始对称 + 长按拆开 + 单行滑动条 ---------------- */
var HOLD_MS = 300;
/** 底部那一行「最后操作」：键盘 + 鼠标都写进来，鼠标插件的验收全靠它 */
function trace(msg) { var el = $('lastkey'); if (el) el.textContent = '最后操作：' + msg; }
var holdTimer = null, holdPress = null;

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
    dragGrip = null; st.grip = null; st.gripArm = null; st.cutPrevAng = null;
    // 非调节态长按：先进调节态，再拆钉，一步完成
    if (add && !st.adjust) enterAdjust();
    togglePinLink(k);
    // 鼠标此刻还按着：清干净，免得松手前的移动落进调节态的抓手分支
    drag = null; dragGrip = null; st.pick = null; st.grip = null; st.gripArm = null; st.cutPrevAng = null;
    draw();
  }, HOLD_MS);
}
var PIN_CN = ['\u2460', '\u2461', '\u2462', '\u2463', '\u2464', '\u2465', '\u2466', '\u2467'];
/** 臂的单行滑动条：点它切臂，长按画布上的钉拆开 */
function refreshPinList() {
  var box = $('pin-list'), row = $('row-pinlist');
  if (!box || !row) return;
  var n = Math.max(1, Math.round(st.arms || 1));
  // 0.5.49：只要有一颗钉就给行 —— 不然单钉状态下根本没有地方切换「相对/绝对」
  // （原来的条件要求 st.multi 且臂数 > 1，把功能藏没了）。
  var show = st.pinMode === 'tag' && !!(st.pins && st.pins.length);
  row.hidden = !show;
  if (!show) return;
  var sig = n + '|' + st.pinIdx + '|' + (st.multi ? 'M' : 'S'), k;
  for (k = 0; k < n; k++) sig += (pinLinked(k) ? 'L' : 'I') + (st.pins[k] && st.pins[k].kind === 'abs' ? 'A' : 'R');
  if (box.getAttribute('data-sig') === sig) return;
  box.setAttribute('data-sig', sig);
  box.innerHTML = '';
  // 0.5.20：一行 = 开关 + 臂号 + 相对/绝对。不再写「对称 / 独立 / 尾巴 20%」这类说明文字。
  var jFrom = st.multi ? 0 : st.pinIdx, jTo = st.multi ? n : st.pinIdx + 1;
  for (var j = jFrom; j < jTo; j++) {
    var r = document.createElement('div');
    // 注意：圆点只表示"这颗钉被激活（独立于对称组）"，不表示"当前选中的是哪颗"。
    // 之前把 on=当前臂 塞进圆点样式，看起来像"我在点第 1 颗"，用户 2026-12-12 纠正过。
    // 0.10.3：单钉时绝不打 off —— 只有一颗钉时它必然在对称组里，打灰会让用户以为这行点不动。
  r.className = 'prow' + (j === st.pinIdx ? ' cur' : '') + ((st.multi && pinLinked(j)) ? ' off' : '');
    r.setAttribute('data-k', j);
    var kd = (st.pins[j] && st.pins[j].kind === 'abs') ? 'abs' : 'rel';
    r.innerHTML = (st.multi ? '<button class="psw"></button>' : '') +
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
  if (acRow) acRow.hidden = !(st.pinMode === 'tag' && st.pins && st.pins.length);
  // 0.10.13：「全部选点」只在多钉（≥2 颗钉）时出现，单钉仍只有「自动选点」
  var caBtn = $('btn-cutall');
  if (caBtn) caBtn.hidden = !(st.multi && st.pins && st.pins.length > 1);
  if (st.pinMode !== 'tag' || !st.pins || !st.pins[st.pinIdx]) return;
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
    // 每一臂按它自己的性质画（0.9.39 起 kind 只存在 pins[k].kind）。
    var kindK = kindAt(k);
    if (kindK === 'rel') {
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
  paintTanTicks(ctx);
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
  // 非调节态不画**抓手**（C2/P）：绝对钉的 P 钉死、尾巴每帧重解，抓手会看着乱动。
  // 但 2026-12-12 用户要求：非调节态也要看得见每臂的脱轨点（否则绝对钉没有下手缩放旋转的地方）。
  // 所以这里不再直接 return，而是只画 E 环、跳过抓手。
  var onlyE = !st.adjust;
  var tg = TMP.sol.pin;
  // 抓手点解在臂 0 坐标系里，当前臂不是臂 0 时先变换过去
  var nA = Math.max(1, Math.round(st.arms || 1));
  var wq = function (q) {
    var w = toDoc(q, st.pinIdx);
    return d2s(w.x, w.y);
  };
  var E = wq(tg.E), C2 = wq(tg.C2), P = wq(tg.P);
  // 0.5.20：多钉时把其余各臂的脱轨点也画成小环（半透明、可点，点它切过去）。
  // 它们不是抓手（不能直接拖），只是「这条臂的脱轨点在这儿」的可见目标。
  if (st.multi && nA > 1) {
    for (var ka = 0; ka < nA; ka++) {
      if (ka === st.pinIdx && !onlyE) continue;
      var eK = (TMP.sol.pins && TMP.sol.pins[ka] && TMP.sol.pins[ka].E) || tg.E;
      var wa = toDoc(eK, ka);
      var qa = d2s(wa.x, wa.y);
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = PINCOL[ka % PINCOL.length];
      ctx.beginPath(); ctx.arc(qa.x, qa.y, 4, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }
  if (onlyE) return;
  var on = st.adjust;
  ctx.save();
  // 切点端的 G1 只看一眼：一小段切线刻度（手柄本身不可调，不画抓手）
  var tanS = wq({ x: tg.E.x + tg.tanE.x * (tg.d / 3), y: tg.E.y + tg.tanE.y * (tg.d / 3) });
  ctx.lineWidth = 1;
  ctx.strokeStyle = on ? 'rgba(126,231,135,.9)' : 'rgba(126,231,135,.4)';
  ctx.beginPath(); ctx.moveTo(E.x, E.y); ctx.lineTo(tanS.x, tanS.y); ctx.stroke();
  // 钉子端手柄：可拖
  // 0.8.8（用户 2026-12-12：三颗手柄全吸在初始钉上）
  // 以前只画「当前那一颗」的手柄，而每颗的臂 0 手柄数据又是同一份，
  // 于是切钉时看到的永远是同一根手柄被搬来搬去。
  // 现在每臂各画自己的手柄：数据取 sol.pins[kc]，坐标按 kc 展开。
  for (var kc = 0; kc < nA; kc++) {
    if (kc !== st.pinIdx && !st.multi) continue;
    var pk2 = (TMP.sol.pins && TMP.sol.pins[kc]) || (kc === st.pinIdx ? tg : null);
    if (!pk2 || !pk2.C2 || !pk2.P) continue;
    var isAct2 = (kc === st.pinIdx);
    var w2 = function (q) { var w = toDoc(q, kc); return d2s(w.x, w.y); };
    var C2kDoc = handleDoc(kc) || pk2.C2;
    var PkDoc = pinDocPt(kc) || pk2.P;
    var C2k = d2s(C2kDoc.x, C2kDoc.y), Pk = d2s(PkDoc.x, PkDoc.y);
    ctx.setLineDash(isAct2 ? [] : [3, 3]);
    ctx.beginPath(); ctx.moveTo(Pk.x, Pk.y); ctx.lineTo(C2k.x, C2k.y); ctx.stroke();
    ctx.setLineDash([]);
    var hs2 = isAct2 ? 4.5 : 3.4;
    ctx.beginPath(); ctx.rect(C2k.x - hs2, C2k.y - hs2, hs2 * 2, hs2 * 2);
    ctx.fillStyle = isAct2 ? 'rgba(126,231,135,.25)' : 'rgba(126,231,135,.10)';
    ctx.fill();
    ctx.strokeStyle = isAct2 ? '#7ee787' : 'rgba(126,231,135,.5)';
    ctx.lineWidth = isAct2 ? 1.5 : 1;
    ctx.stroke();
  }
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
  var d = toArm0(dDoc, st.pinIdx);
  var tol = 9 / ((view.scale || 1) * (view.zoom || 1));   // 以前漏乘 zoom，面板缩放越小越难按中
  var order = [['p', g.p], ['c2', g.c2], ['e', g.e]];
  for (var i = 0; i < order.length; i++) {
    var q = order[i][1];
    if (Math.hypot(d.x - q.x, d.y - q.y) <= tol) { st.gripArm = st.pinIdx || 0; return order[i][0]; }
  }
  // 0.10.10：别的臂的脱钉点环也要能抓。每臂的 E 都是同一份 cutFrac 落在自己臂角上，
  // 抓到哪一臂就用哪一臂的局部系解释光标；否则那个点会被当成当前臂内圈，
  // 切点整段塌到中心（用户看到的「脱钉点跨臂跳」）。
  if (st.multi && st.pins && TMP.sol && TMP.sol.pins) {
    for (var kk = 0; kk < st.pins.length; kk++) {
      if (kk === (st.pinIdx || 0)) continue;
      var Ek = TMP.sol.pins[kk] && TMP.sol.pins[kk].E;
      if (!Ek) continue;
      var dk = toArm0(dDoc, kk);
      if (Math.hypot(dk.x - Ek.x, dk.y - Ek.y) <= tol) { st.gripArm = kk; return 'e'; }
    }
  }
  return null;
}
function applyGrip(dDoc) {
  var g = gripPts();
  // 抓手点都解在臂 0 坐标系里，光标先变换过去（当前臂是 0 时就是它自己）
  var nA = Math.max(1, Math.round(st.arms || 1));
  var d = toArm0(dDoc, st.pinIdx);
  if (st.grip === 'p' || !g) { setPinAt(dDoc); }
  else if (st.grip === 'e') {
    // 0.10.10：抓到哪一臂的环，就用哪一臂的局部系解释光标（缺省=当前臂）
    d = toArm0(dDoc, (st.gripArm == null) ? (st.pinIdx || 0) : st.gripArm);
    // 沿螺线找最近点 → 反推「切断多少弧长」
    // 0.1.23：只在本段邻域里找（±15% 弧长）。整条搜索会让 E 在末端与内圈贴近处
    // 直接翻到另一圈上（实测：拖到头会跳到另一端）。
    var sol = TMP.sol, o = makeOpt();
    if (!sol || !o) return;
    // 0.10.11：切点只有极坐标的一维自由度 —— 只累计光标绕圆心的**角度增量**，
    // 半径完全不参与。于是「拉半径」不再能快速伸缩圈数，最近点也不会翻到里圈。
    // 抓住的那一下只记录起始角、不移动切点（所以按下不跳）。
    var ax = d.x - o.cx, ay = d.y - o.cy;
    if (Math.hypot(ax, ay) < 20) return;                 // 圆心附近角度不可靠：冻结
    var ang = Math.atan2(ay, ax);
    if (st.cutPrevAng == null) {
      st.cutPrevAng = ang;
      st.cutThetaPrev = (sol.pin && typeof sol.pin.cutTheta === 'number') ? sol.pin.cutTheta : sol.thetaEnd * 0.8;
      return;
    }
    var dth = ang - st.cutPrevAng;
    while (dth > Math.PI) dth -= TAU;
    while (dth < -Math.PI) dth += TAU;
    // 0.10.12：符号反了 —— 实测（test/probe-dir.js）光标每步 +6.87° 时切点每步 −6.87°，
    // 正好反向。原因待查（cutByArc 与 cutFracAtTheta 名义上互为反函数，往返却是反的），
    // 这里先按实测符号取负，探针 15.2/18.3 与新方向断言同时把关。
    // 0.99.2：符号随旋转方向翻转。0.10.12 实测的负号是在默认 ccw=true（逆）下量的；
    // ccw=false（顺）时曲线参数方向相反，同一手动作业必须取正号，否则脱钉点反着跑。
    var thNew = st.cutThetaPrev + (st.ccw ? -dth : dth);
    var loTh = sol.thetaEnd * 1e-4, hiTh = sol.thetaEnd;
    if (thNew < loTh) thNew = loTh;
    if (thNew > hiTh) thNew = hiTh;
    st.cutPrevAng = ang;
    st.cutThetaPrev = thNew;
    var cf = S.cutFracAtTheta(sol, thNew);
    var pIdx = st.pinIdx || 0, pOwn = st.pins && st.pins[pIdx];
    if (pOwn && pOwn.linked === false) pOwn.cutFrac = cf; else st.cutFrac = cf;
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
    // 0.10.4：d 是**臂 0 局部**坐标，而 setHandleDoc 的契约是**文档**坐标（handleDoc 原样返回它）。
    // 旧代码直接把臂 0 坐标当文档坐标存下去 —— 第 1 臂 k=0 时两者相同，所以这个错一直藏着；
    // 第 2/3 臂就少转一个臂角：实测把光标拖到目标点后，手柄落在偏 471.8pt / 589.7pt 的位置。
    // 换算只在这一个出口做一次。
    setHandleDoc(armPoint(d, st.pinIdx, nA, { thetaV: st.thetaV }));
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
  var tagTail = !!(st.pinMode === 'tag' && st.pins && st.pins[st.pinIdx]);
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
/** armPoint 的逆：文档 → 主臂（臂 0）坐标。 */
function invArmPoint(p, k, n, o) {
  n = Math.max(1, n || 1);
  if (!st.center) return { x: p.x, y: p.y };
  if (st.mirror && n > 1 && (k % 2 === 1)) {
    var q = S.rotPoint(p, -TAU * (k - 1) / n, st.center.x, st.center.y);
    var psi = (o && o.thetaV != null ? o.thetaV : st.thetaV) + Math.PI / n;
    return S.mirrorPoint(q, psi, st.center.x, st.center.y);
  }
  return S.rotPoint(p, -TAU * k / n, st.center.x, st.center.y);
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
  if (st.pinMode === 'tag' && st.pins && st.pins[st.pinIdx]) return pinDocPt(st.pinIdx);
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
  st.adjust = false; st.pick = null; st.grip = null; st.gripArm = null; st.cutPrevAng = null; dragGrip = null;
  $('cv').style.cursor = 'default';
  syncUI(); draw();
}
/** 圆心与外端的抓手：圆心永远在，外端在非调节态给一个落点 */
/* ---- 切线刻度（0.9.38）：每条臂在切点 E 画一根 30px 的切线短针 + 臂号。
   存在的唯一目的是让「屏幕上那条曲线的走向」和「模型给的切线」能当场比对：
   针贴住曲线 = 角度没坏；哪条臂的曲线与针明显分叉 = 那条臂真错。
   删除方式：把 TAN_TICK 改成 false，或者整段删掉（调用处一行）。 */
var TAN_TICK = true;
function paintTanTicks(ctx) {
  if (!TAN_TICK || DEVL < 2) return;   /* 0.99.1: 切线量尺只在全量调试层(DEVL=2)出现 */
  var sol = TMP.sol; if (!sol || !sol.pins) return;
  var n = Math.max(1, Math.round(st.arms || 1));
  var COL = ['#ffd166', '#6ee7b7', '#c4b5fd'];
  var LAB = ['\u2460', '\u2461', '\u2462', '\u2463'];
  ctx.save();
  ctx.lineWidth = 2.8;
  for (var k = 0; k < n; k++) {
    var q = sol.pins[k] || (k === st.pinIdx ? sol.pin : null);
    if (!q || q.mode !== 'tag' || !q.tanE) continue;
    // 0.9.39 / bug 4：针画在钉的位置上，方向取该臂 E 处的切线
    var p0 = toDoc(q.P, k);
    var p1 = toDoc({ x: q.P.x + q.tanE.x, y: q.P.y + q.tanE.y }, k);
    var dx = p1.x - p0.x, dy = p1.y - p0.y, L = Math.hypot(dx, dy) || 1;
    var s0 = d2s(p0.x, p0.y);
    var s1 = d2s(p0.x + dx / L * 62, p0.y + dy / L * 62);
    var s2b = d2s(p0.x - dx / L * 12, p0.y - dy / L * 12);
    var col = COL[k % COL.length];
    ctx.strokeStyle = col;
    ctx.beginPath(); ctx.moveTo(s2b.x, s2b.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(s0.x, s0.y, 3.4, 0, TAU); ctx.fill();
    ctx.font = 'bold 14px "Segoe UI","Microsoft YaHei UI"';
    ctx.fillText(LAB[k % LAB.length], s1.x + 6, s1.y - 6);
  }
  ctx.restore();
}

function paintHandles(o) {
  var ctx = $('cv').getContext('2d');
  var c = d2s(o.cx, o.cy);
  ctx.beginPath(); ctx.arc(c.x, c.y, 4.2, 0, TAU);
  ctx.fillStyle = '#e06c75'; ctx.fill();
  cross(ctx, c.x, c.y, 9, 'rgba(224,108,117,.9)');
  if (st.adjust) return;
  // 有钉：钉本身就是手柄，再画圆环只会两个形状叠在一起
  if (st.pinMode === 'tag' && st.pins && st.pins[st.pinIdx]) return;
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
      if (st.pinMode === 'tag' && st.pins && st.pins.length) {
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
    // 0.10.1：拖圆心也吸参考的中心（圆/闭合路径质心/对象包围盒中心），只吸中心不吸锚点。
    var sc = snapCenter(nc);
    if (sc) { nc = { x: sc.x, y: sc.y }; st.lastSnap = sc; } else { st.lastSnap = null; }
    // 相对钉跟着本体走，绝对钉整对原地不动 —— 只有 setBody 能做这件事。
    setBody({ center: nc });
    return;
  }

  if (drag.mode === 'scale') {
    var spS = snapPt(d);
    if (spS) { d = { x: spS.x, y: spS.y }; st.lastSnap = spS; } else { st.lastSnap = null; }
    var sdx = d.x - st.center.x, sdy = d.y - st.center.y;
    var sdist = Math.hypot(sdx, sdy);
    if (sdist < 1) return;
    var nb = {};
    if (!e.altKey) nb.rEnd = Math.max(1, drag.r0 * sdist / drag.d0);
    if (!e.shiftKey) nb.thetaV = drag.thv0 + (Math.atan2(sdy, sdx) - drag.a0);
    if (nb.rEnd == null) nb.rEnd = st.rEnd;
    if (nb.thetaV == null) nb.thetaV = st.thetaV;
    setBody(nb);
    return;
  }

  if (!st.center) { st.center = { x: drag.x, y: drag.y }; }
  var spZ = snapPt(d);
  if (spZ) { d = { x: spZ.x, y: spZ.y }; st.lastSnap = spZ; } else { st.lastSnap = null; }
  var dx = d.x - st.center.x, dy = d.y - st.center.y;
  var dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  // 先让 setBody 读旧本体，再把半径/相位一起换掉；这里绝不能先写 st.*。
  setBody({ rEnd: dist, thetaV: Math.atan2(dy, dx) });
}
function onUp(e) {
  clearHold();
  trace('抬起 ' + (drag ? drag.mode + (drag.moved ? '(已动)' : '(未动)') : (dragGrip ? '抓手' : '空')));
  if (drag && drag.mode === 'pan') {
    drag = null; $('cv').style.cursor = spaceDown ? 'grab' : 'default'; return;
  }
  if (dragGrip) { dragGrip = null; st.grip = null; st.gripArm = null; st.cutPrevAng = null; st.cutPrevAng = null; st.lastSnap = null; st.ctrlNow = false; st.c2Axis = null; draw(); return; }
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
  if ($('seg-pinkind')) setPills($('seg-pinkind'), kindAt(st.pinIdx));   // 0.5.20：改用每行内的按钮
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
    setBody({ family: b.getAttribute('data-v') });
  });
  if ($('seg-pinkind')) $('seg-pinkind').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    setPinKind(b.getAttribute('data-v'));
    draw();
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
  $('sw-dir').addEventListener('click', function () { setBody({ ccw: !st.ccw }); });
  $('sw-mirror').addEventListener('click', function () { setBody({ mirror: !st.mirror }); });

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
      if (cfg[0] === 'in-turns') setBody({ turns: v });
      else if (cfg[0] === 'in-arms') setBody({ arms: Math.round(v) });
      else setBody({ growth: v });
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
    if (st.pinMode === 'tag' && st.pins && st.pins.length) { trace('双击 → 进调节态'); enterAdjust(); return; }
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
var PKEY = 'bs.presets.v2';
function purgeOldPresets() {
  try {
    // v1 存的是文档坐标的钉，跨文档必错；正式版发布前一律丢弃。
    var raw = localStorage.getItem('bs.presets.v1');
    if (raw) logErr('preset-purge ' + new Date().toISOString() + ' ' + raw);
    localStorage.removeItem('bs.presets.v1');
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
    v: 2, family: st.family,
    grow: num(sol ? sol.growth : st.growth, 3),
    turns: num(sol ? sol.turns : st.turns, 3),
    arms: st.arms, density: st.density, mirror: !!st.mirror, dir: st.ccw ? 'ccw' : 'cw',
    cutFrac: num(st.cutFrac || 0.2, 4), pins: []
  };
  if (st.pinMode === 'tag' && st.pins && st.pins.length && st.center && st.rEnd) {
    // 只存无量纲极坐标：换个文档、换圆心/半径也能用；不存任何文档坐标。
    var c = st.center, rr = st.rEnd, th = st.thetaV || 0;
    base.pins = st.pins.map(function (q) {
      var dx = q.pin.x - c.x, dy = q.pin.y - c.y;
      var hdx = q.handle ? q.handle.x - q.pin.x : 0;
      var hdy = q.handle ? q.handle.y - q.pin.y : 0;
      return {
        rho: num(Math.hypot(dx, dy) / rr, 6),
        theta: num((Math.atan2(dy, dx) - th) * R2D, 6),
        kind: q.kind === 'abs' ? 'abs' : 'rel',
        linked: !!q.linked,
        cutFrac: num(pinCut(q), 4),
        hrho: q.handle ? num(Math.hypot(hdx, hdy) / rr, 6) : null,
        htheta: q.handle ? num((Math.atan2(hdy, hdx) - th) * R2D, 6) : null
      };
    });
  }
  if (!base.pins.length && st.pendingPins && st.pendingPins.length) {
    // 已载入但还没拖出大小：保留原极坐标，别让「保存预设」把钉清空。
    base.pins = st.pendingPins.map(function (q) {
      return { rho: q.rho, theta: q.theta, kind: q.kind, linked: !!q.linked,
               hrho: q.hrho, htheta: q.htheta };
    });
  }
  return base;
}
function sig(p) {
  // 只比用户能改的输入，且位数统一到足够粗：避免「载入→回算→再取整」造成永远判为已改动
  var r = function (v, n) { var k = Math.pow(10, n); return Math.round((Number(v) || 0) * k) / k; };
  var pins = (p.pins || []).map(function (q) {
    return [r(q.rho, 3), r(q.theta, 3), q.kind || null, q.linked ? 1 : 0,
            q.hrho == null ? null : r(q.hrho, 3), q.htheta == null ? null : r(q.htheta, 3)];
  });
  return JSON.stringify({ f: p.family, g: r(p.grow, 2), t: r(p.turns, 3), n: p.arms, d: p.density, mi: !!p.mirror, di: p.dir, pin: pins });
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
  // 本体参数直接交给 setBody；center/rEnd 一个都不碰，等用户拖出大小再落钉。
  st.pinMode = 'none'; st.pins = []; st.pinIdx = 0; st.multi = false; st.pendingPins = null;
  setBody({ family: p.family, growth: p.grow, turns: p.turns, arms: p.arms,
            density: p.density, mirror: !!p.mirror, ccw: p.dir !== 'cw' });
  st.cutFrac = (p.cutFrac != null ? p.cutFrac : 0.2);
  st.pendingPins = (p.pins && p.pins.length) ? p.pins.map(function (q) {
    return { rho: Number(q.rho) || 0, theta: Number(q.theta) || 0,
             kind: q.kind === 'abs' ? 'abs' : 'rel', linked: !!q.linked,
             cutFrac: (q.cutFrac == null ? null : Number(q.cutFrac)),
             hrho: q.hrho == null ? null : Number(q.hrho),
             htheta: q.htheta == null ? null : Number(q.htheta) };
  }) : null;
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
  $('btn-autocut').addEventListener('click', function () { autoCut(); });
$('btn-cutall').addEventListener('click', autoCutAll);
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
      localStorage.setItem(PKEY, JSON.stringify([
        { v: 2, name: '阿基米德基准', family: 'arch', turns: 3, arms: 3, density: 8, mirror: false, ccw: true, pins: [] },
        { v: 2, name: '对数·黄金比例·两条臂·中段经过外缘 55% 的版本', family: 'log', growth: 6.854, turns: 2.5, arms: 2, density: 8, mirror: true, ccw: true, pins: [] },
        { v: 2, name: '费马四圈', family: 'fermat', turns: 4, arms: 1, density: 6, mirror: false, ccw: true, pins: [] }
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
    st.pins = [{ pin: { x: st.center.x + 1.02 * st.rEnd * Math.cos(a2),
                        y: st.center.y + 1.02 * st.rEnd * Math.sin(a2) },
                 handle: null, kind: q.pinkind === 'abs' ? 'abs' : 'rel', linked: true }];
    st.pinIdx = 0; st.multi = false;
  }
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
    if (st.pinMode === 'tag' && st.pins && st.pins.length) { ev.preventDefault(); deletePinAction(); }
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
  if (st.multi) { ev.preventDefault(); exitMultiPin(); return; }
  if (st.adjust) { exitAdjust(); return; }
  // 不在调节态时：Esc 清空当前这根，好重新点一个圆心（单击空白现在只忽略，不再重开）
  if (!drag && !dragGrip && st.center) {
    st.center = null; st.rEnd = null; st.thetaV = null;
    st.pinMode = 'none'; st.pins = []; st.pinIdx = 0; st.multi = false; st.pendingPins = null;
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
bindUI(); trace('ui:bound'); bindPresets(); trace('presets:bound'); bindUpdate(); trace('update:bound');
try { refInfo(); } catch (eR0) {}
// 启动自证：万一又是「点了没反应」，这一行会自己说出新代码有没有加载
try {
  $('applyChk').textContent = 'JS 已加载 · Ctrl+Enter 应用 · Ctrl+R 刷新选区';
// 0.99.0：调试层默认关 → 状态行不可见（出错时 .bad 仍会显示；热键 Ctrl+Shift+Alt+D 唤起）
document.body.classList.toggle('dev', DEVL > 0);
  st._c2Shown = 0;
  var hintEl = $('pin-hint');
  if (hintEl) {
    hintEl.textContent = (st.pins && st.pins.length)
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

// 调试层全量档的「复制」按钮（0.9.23）
if ($('dbg-copy')) $('dbg-copy').addEventListener('click', function () { dbgCopy(); });

// 点版本号显示轨迹（排查用，不给用户做功能）
if ($('upd-msg')) {
  $('upd-msg').addEventListener('click', function () {
    showFatal('启动轨迹\n' + TRACE.join('\n'));
  });
}

// 暴露给调试
/* ---------------- 0.9.34 驱动层 ops ----------------
   为什么有这一层：面板上的每个操作只许走 ops.xxx()，自动测试调同一批函数 ——
   「测试驱动的路径」与「用户按的路径」物理上是同一条。判断依据来自 0.9.x 事故：
   199 条断言全从内部函数驱动，屏幕上却仍然是老样子（见 AGENTS「驱动层与不变量测试」）。
   今天这些成员大多是转发（保证与老路径逐字节等价），以后修手柄/钉的写入口就只在这里改。 */
var ops = {
  /** 切到第 k 颗钉（面板：点行 / 点脱轨点环） */
  switchPin: function (k) { switchPinIdx(k); draw(); return st.pinIdx; },
  /** 长按第 k 颗钉 = 拆开/装回对称组（面板：长按圆点） */
  toggleLink: function (k) { var on = togglePinLink(k); draw(); return on; },
  /** 切这颗钉的性质（面板：行内 相对/绝对） */
  setKind: function (kind) { setPinKind(kind); draw(); return kindAt(st.pinIdx); },
  /** 把第 k 颗钉拖到文档坐标 p（面板：拖钉到 p） */
  dragPinTo: function (k, p) { if (k != null && k !== st.pinIdx) { switchPinIdx(k); draw(); } setPinAt(p); draw(); return pinDocPt(k); },
  /** 把当前这颗的手柄拖到文档坐标 p（面板：拖手柄到 p） */
  dragHandleTo: function (p) { setC2(p); draw(); return handleDoc(); },
  /** 臂数（面板：臂数输入框） */
  setArms: function (n) { setBody({ arms: n }); return st.arms; },
  /** 半径（面板：半径输入框） */
  setRadius: function (r) { setBody({ rEnd: r }); return st.rEnd; },
  /** 圆心（面板：拖画布定圆心） */
  setCenter: function (p) { setBody({ center: p }); return st.center; },
  /** 删掉第 k 颗钉（面板：Delete） */
  exitMultiPin: exitMultiPin,
  deletePin: function (k) { if (k != null && k !== st.pinIdx) { switchPinIdx(k); draw(); } deletePinAction(); draw(); return st.pins.length; },
  /** 0.10.0-a1：以下为补全的驱动入口（金读数与断言都走这里，面板处理器是同一串语句） */
  /** 召唤一颗钉（面板：双击画布无钉处，dblclick 处理器 2930-2936 行） */
  dropPin: function (p) {
    if (!st.center || !st.rEnd) return null;
    st.pinMode = 'tag'; st.pins = []; st.pinIdx = 0;
    setPinAt(p); enterAdjust(); draw();
    return pinDocPt(0);
  },
  /** 进/出调节态（面板：双击 / Esc） */
  adjust: function (on) { if (on) enterAdjust(); else exitAdjust(); draw(); return !!st.adjust; },
  /** 长按第 k 颗钉（面板：长按圆点）＝首次进入多钉并拆开那一颗 */
  holdPin: function (k) { var r = togglePinLink(k); syncUI(); draw(); return r; },
  /** 圈数 / 相位 / 交替镜像 / 曲线族（面板：对应输入框与开关） */
  setTurns: function (n) { setBody({ turns: n }); return st.turns; },
  setTheta: function (deg) { setBody({ thetaV: (+deg || 0) * Math.PI / 180 }); return st.thetaV; },
  setAlternating: function (on) { setBody({ mirror: !!on }); return !!st.mirror; },
  setFamily: function (f) { setBody({ family: f }); return st.family; }
};

window.__bs = {
  devCycle: devCycle, devLevel: function () { return DEVL; },
  autoCutAll: autoCutAll, autoCut: autoCut,
  ops: ops, exitMultiPin: exitMultiPin, allPinsLinked: allPinsLinked, st: st, draw: draw, syncUI: syncUI, solve: S.solve, makeOpt: makeOpt,
  toArm0: toArm0, toDoc: toDoc, setBody: setBody, kindAt: kindAt, pinForSolve: pinForSolve,
  alignC2: function (t) { alignC2(t); },
  snapPt: function (q) { return snapPt(q); },
  sol: function () { return TMP.sol; }, armPoint: armPoint, invArmPoint: invArmPoint,
  dbgDump: dbgDump, dbgCopy: dbgCopy,
  tailTurn: tailTurn, cutScan: cutScan, autoCut: autoCut,
  setPinAt: setPinAt,
  setPinKind: setPinKind, handleDoc: handleDoc, d2s: d2s, s2d: s2d, centerHit: centerHit,
  pinLinked: pinLinked, togglePinLink: togglePinLink, refreshPinList: refreshPinList, pinCut: pinCut,
  hitTagGrip: function (q) { return hitTagGrip(q); },
  dragState: function () { return drag; }, grip: function () { return st.grip; },
  gripPts: gripPts, s2d: s2d, d2s: d2s,
  cx: function () { return $('cv'); },
  switchPinIdx: switchPinIdx, enterAdjust: enterAdjust,
  outerPt: outerPt, outerPts: outerPts, inShell: inShell, gripPts: gripPts, applyGrip: applyGrip,
  distToArms: distToArms, enterAdjust: enterAdjust, exitAdjust: exitAdjust,
  curParams: curParams, loadPreset: loadPreset, dirtyNow: dirtyNow, purgeOldPresets: purgeOldPresets,
  tmpArms: function () { return TMP.arms; }, tmpSol: function () { return TMP.sol; },
  buildSnap: buildSnap, snapPt: snapPt, snapPool: function () { return SNAP; }, setPinAt: setPinAt,
  setRef: function (r) { st.ref = r; buildSnap(); },
  tmpShell: function () { return shellR; },
  fitView: fitView,
  viewW: function () { return view.w; }, viewH: function () { return view.h; },
  zoom: function () { return view.zoom; },
  switchPinIdx: switchPinIdx, pinsForSolve: pinsForSolve, clonePin: clonePin, setC2: setC2,
  pinHandlePt: pinHandlePt, pinDocPt: pinDocPt, armPoint: armPoint,
  invArmPoint: invArmPoint, hitAnyPin: hitAnyPin,
  setPinIdx: function (k) { switchPinIdx(k); },
  holdPending: function () { return !!holdPress; },
  dragMode: function () { return drag ? drag.mode : null; } };

try { initUpdate(); } catch (eUpd) { }

/* ---------------- 更新通道（照更好的旋转：js/update.js） ---------------- */
var Upd = (typeof window !== 'undefined' && window.BSUpdate) || null;
var pendingMeta = null;
function updBtn(t) { var b = $('btn-upd'); if (b) b.textContent = t; }
function doCheckUpd(silent) {
  if (!Upd) { if (!silent) toast('更新组件未加载', 3000); return; }
  if (!Upd.NODE) { if (!silent) toast('需要重启 Illustrator 才能联网更新', 3600); return; }
  if (!silent) updBtn('检查中…');
  Upd.check(VER, function (err, meta, hasNew) {
    if (err) { updBtn('检查更新'); if (!silent) toast('检查失败：' + (err && err.message || err), 4200); return; }
    if (!hasNew) { pendingMeta = null; updBtn('检查更新'); if (!silent) toast('已是最新版 v' + VER, 2600); return; }
    pendingMeta = meta;
    updBtn('更新到 v' + meta.version);
    if (!silent) toast('发现新版本 v' + meta.version + '，再点一次更新', 4200);
  });
}
function doUpdate(meta) {
  if (!Upd || !Upd.NODE) { toast('需要重启 Illustrator 才能联网更新', 3600); return; }
  if (!EXT) { toast('定位不到扩展目录，更新中止', 3600); return; }
  updBtn('下载中…');
  Upd.updateNow(meta, EXT, {
    onProgress: function (got, total) { updBtn('下载 ' + (total ? Math.round(got / total * 100) : 0) + '%'); },
    onStage: function (stg) {
      if (stg === 'extract') updBtn('解压中…');
      else if (stg === 'install') updBtn('安装中…');
      else if (stg === 'verify') updBtn('校验中…');
    }
  }, function (err) {
    if (err) { updBtn('重试更新'); toast('更新失败：' + (err && err.message || err), 4600); return; }
    updBtn('已更新');
    toast('已更新到 v' + meta.version + '，关掉面板重开生效', 5000);
    pendingMeta = null;
  });
}
function initUpdate() {
  var btn = $('btn-upd');
  if (!btn) return;
  btn.addEventListener('click', function () { if (pendingMeta) doUpdate(pendingMeta); else doCheckUpd(false); });
}

})();
