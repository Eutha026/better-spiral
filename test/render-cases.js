/*! BetterSpiral · 离线验收台：把若干参数组合渲染成一张 SVG 总览（node BetterSpiral/test/render-cases.js） */
'use strict';
var fs = require('fs'), path = require('path');
var S = require('../src/spiral-core.js');
var D2R = S.D2R, R2D = S.R2D;

var OUT = path.join(__dirname, '_out');
fs.mkdirSync(OUT, { recursive: true });

var TH = 30 * D2R;
function opt(e) {
  var o = {
    family: 'arch', cx: 0, cy: 0, rEnd: 140, thetaV: TH,
    turns: 1, growth: S.GOLDEN_GROWTH, ccw: true,
    density: 8, arms: 1, mirror: false, pin: null
  };
  for (var k in e) o[k] = e[k];
  return o;
}

var CASES = [
  { t: '阿基米德 · 3 圈 · 1 臂', o: opt({ turns: 3 }) },
  { t: '阿基米德 · 3 圈 · 3 臂', o: opt({ turns: 3, arms: 3 }) },
  { t: '阿基米德 · 3 圈 · 3 臂 · 交替镜像', o: opt({ turns: 3, arms: 3, mirror: true }) },
  { t: '对数 · 黄金 2 圈 · 1 臂', o: opt({ family: 'log', turns: 2 }) },
  { t: '对数 · 增长 2.0 · 2 圈', o: opt({ family: 'log', turns: 2, growth: 2 }) },
  { t: '费马 · 2 圈 · 1 臂', o: opt({ family: 'fermat', turns: 2 }) },
  { t: '费马 · 2 圈 · 5 臂', o: opt({ family: 'fermat', turns: 2, arms: 5 }) },
  { t: '中段经过 · 阿基米德 · 钉在 50%', o: opt({ turns: 1, pin: { mode: 'mid', rRatio: 0.5, backRad: 25 * D2R } }) },
  { t: '中段经过 · 对数 · 钉在 55%', o: opt({ family: 'log', turns: 4, pin: { mode: 'mid', rRatio: 0.55, backRad: 60 * D2R } }) },
  { t: '顺时针 · 阿基米德 3 圈', o: opt({ turns: 3, ccw: false }) },
  { t: '精修档 · 12/圈 · 3 圈', o: opt({ turns: 3, density: 12 }) },
  { t: '长螺线 · 8 圈 · 2 臂', o: opt({ turns: 8, arms: 2 }) },
  { t: '末端脱轨 · 阿基米德 3 圈', o: opt({ rEnd: 150, turns: 3 }), pinRel: { x: -116, y: 171 } },
  { t: '末端脱轨 · 费马 2 圈 · 3 臂', o: opt({ family: 'fermat', rEnd: 145, turns: 2, arms: 3 }), pinRel: { x: -71, y: 194 } }
];

function fmt(v) { return (Math.round(v * 1000) / 1000).toString(); }
function polar(r, a) { return { x: r * Math.cos(a), y: r * Math.sin(a) }; }

function cell(c, idx, x0, y0, size) {
  var cx = x0 + size / 2, cy = y0 + size / 2;
  var o = c.o;
  o.cx = cx; o.cy = cy;
  if (c.pinRel) o.pin = { mode: 'tag', x: cx + c.pinRel.x, y: cy + c.pinRel.y, cutFrac: 0.2 };
  var sol = S.solve(o);
  var arms = S.buildArms(sol, o);
  var count = S.anchorCount(sol, o);
  var dev = maxDev(sol, o);
  var s = [];

  // 拖拽方向参考线
  var end = polar(o.rEnd, o.thetaV);
  s.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + fmt(cx + end.x) + '" y2="' + fmt(cy + end.y) + '" stroke="#3d3d3d" stroke-width="0.6" stroke-dasharray="3 3"/>');
  // 参考圆
  s.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + o.rEnd + '" fill="none" stroke="#333" stroke-width="0.6"/>');

  arms.forEach(function (arm) {
    s.push('<path d="' + S.toSvgD(arm) + '" fill="none" stroke="#3f8cff" stroke-width="1.4" stroke-linecap="round"/>');
    arm.forEach(function (a) {
      s.push('<circle cx="' + fmt(a.x) + '" cy="' + fmt(a.y) + '" r="1.5" fill="#ffb454"/>');
    });
  });

  // 约束钉
  if (sol.pin && sol.pin.mode === 'tag') {
    // 脱轨：钉就是终点，直接画在 P 上（P 已是画布绝对坐标）
    var px = sol.pin.P.x, py = sol.pin.P.y;
    s.push('<circle cx="' + fmt(px) + '" cy="' + fmt(py) + '" r="4.5" fill="none" stroke="#7ee787" stroke-width="1.2"/>');
    s.push('<line x1="' + fmt(px - 7) + '" y1="' + fmt(py) + '" x2="' + fmt(px + 7) + '" y2="' + fmt(py) + '" stroke="#7ee787" stroke-width="1"/>');
    s.push('<line x1="' + fmt(px) + '" y1="' + fmt(py - 7) + '" x2="' + fmt(px) + '" y2="' + fmt(py + 7) + '" stroke="#7ee787" stroke-width="1"/>');
  } else if (sol.pin) {
    var sgn = o.ccw ? -1 : 1;
    var P = {
      x: cx + sol.pin.d * Math.cos(sol.pin.alpha),
      y: cy + sol.pin.d * Math.sin(sol.pin.alpha)
    };
    s.push('<circle cx="' + fmt(P.x) + '" cy="' + fmt(P.y) + '" r="4.5" fill="none" stroke="#7ee787" stroke-width="1.2"/>');
    s.push('<line x1="' + fmt(P.x - 7) + '" y1="' + fmt(P.y) + '" x2="' + fmt(P.x + 7) + '" y2="' + fmt(P.y) + '" stroke="#7ee787" stroke-width="1"/>');
    s.push('<line x1="' + fmt(P.x) + '" y1="' + fmt(P.y - 7) + '" x2="' + fmt(P.x) + '" y2="' + fmt(P.y + 7) + '" stroke="#7ee787" stroke-width="1"/>');
  }
  // 圆心
  s.push('<circle cx="' + cx + '" cy="' + cy + '" r="2" fill="#e06c75"/>');

  var info = count.perArm + '/臂 · 共 ' + count.total + ' · 偏差 ' + dev.toFixed(3) + 'pt';
  if (sol.pin && sol.pin.mode === 'tag') info += ' · 末端改笔' + Math.round(sol.pin.cutFrac * 100) + '%';
  else if (sol.pin) info += ' · 钉残差 ' + sol.pin.residual.toFixed(3);
  var warn = sol.warnings.length ? ' ⚠' + sol.warnings.map(function (w) { return w.code; }).join(',') : '';
  return '<g><rect x="' + x0 + '" y="' + y0 + '" width="' + size + '" height="' + size + '" fill="#1d1d1d" stroke="#333"/>' +
    s.join('') +
    '<text x="' + (x0 + 8) + '" y="' + (y0 + 16) + '" fill="#d8d8d8" font-size="11" font-family="Segoe UI,Microsoft YaHei UI">' + c.t + warn + '</text>' +
    '<text x="' + (x0 + 8) + '" y="' + (y0 + size - 8) + '" fill="#9a9a9a" font-size="10" font-family="Segoe UI,Microsoft YaHei UI">' + info + '</text>' +
    '</g>';
}

function maxDev(sol, o) {
  var arm = S.buildArm(sol, o).anchors;
  // 末端脱轨的最后一锚点是自由段终点，不属于螺线，比较时必须去掉，否则「偏差」毫无意义
  if (sol.pin && sol.pin.mode === 'tag') arm = arm.slice(0, -1);
  var truth = S.sampleCurve(sol, o, 60);
  var bz = S.sampleBezier(arm, 24);
  var m = 0;
  for (var i = 0; i < bz.length; i++) {
    var best = Infinity;
    for (var j = 0; j + 1 < truth.length; j++) {
      var a = truth[j], b = truth[j + 1];
      var vx = b.x - a.x, vy = b.y - a.y, wx = bz[i].x - a.x, wy = bz[i].y - a.y;
      var L2 = vx * vx + vy * vy;
      var t = L2 > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / L2)) : 0;
      var d = Math.hypot(bz[i].x - (a.x + vx * t), bz[i].y - (a.y + vy * t));
      if (d < best) best = d;
    }
    if (best > m) m = best;
  }
  return m;
}

var COLS = 4, SIZE = 300, PAD = 12, TOP = 52;
var rows = Math.ceil(CASES.length / COLS);
var W = COLS * (SIZE + PAD) + PAD, H = TOP + rows * (SIZE + PAD) + PAD;
var body = CASES.map(function (c, i) {
  var col = i % COLS, row = Math.floor(i / COLS);
  return cell(c, i, PAD + col * (SIZE + PAD), TOP + row * (SIZE + PAD), SIZE);
}).join('');

var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
  '<rect width="' + W + '" height="' + H + '" fill="#232323"/>' +
  '<text x="' + PAD + '" y="24" fill="#d8d8d8" font-size="15" font-family="Segoe UI,Microsoft YaHei UI">BetterSpiral · 数学核总览</text>' +
  '<text x="' + PAD + '" y="42" fill="#9a9a9a" font-size="11" font-family="Segoe UI,Microsoft YaHei UI">蓝=贝塞尔链 · 橙点=锚点 · 绿十字=约束钉 · 红点=圆心 · 虚线=拖拽方向</text>' +
  body + '</svg>';

var html = '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#232323}</style>' + svg;
fs.writeFileSync(path.join(OUT, 'cases.html'), html, 'utf8');
fs.writeFileSync(path.join(OUT, 'cases.svg'), svg, 'utf8');
console.log('wrote ' + path.join(OUT, 'cases.html') + ' (' + W + 'x' + H + ')');
CASES.forEach(function (c) {
  var oo = c.o;
  if (c.pinRel) { oo = JSON.parse(JSON.stringify(c.o)); oo.cx = 0; oo.cy = 0; oo.pin = { mode: 'tag', x: c.pinRel.x, y: c.pinRel.y, cutFrac: 0.2 }; }
  var sol = S.solve(oo);
  var n = S.anchorCount(sol, c.o);
  console.log('  ' + c.t + ' → ' + n.perArm + '/臂 共' + n.total +
    (sol.pin && sol.pin.mode === 'tag' ? ' 末端改笔=' + Math.hypot(sol.pin.P.x - sol.pin.E.x, sol.pin.P.y - sol.pin.E.y).toFixed(2) + 'pt'
       : (sol.pin ? ' 钉残差=' + sol.pin.residual.toFixed(4) : '')) +
    (sol.warnings.length ? ' ⚠' + sol.warnings.map(function (w) { return w.code; }).join(',') : ''));
});
