/*! BetterSpiral · 数学核离线断言（node BetterSpiral/test/core.test.js） */
'use strict';
var S = require('../src/spiral-core.js');
var TAU = S.TAU, D2R = S.D2R, R2D = S.R2D;

var pass = 0, fail = 0, fails = [];
function ok(cond, name, extra) {
  if (cond) { pass++; }
  else { fail++; fails.push(name + (extra ? ' — ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
}
function near(a, b, tol, name) { ok(Math.abs(a - b) <= tol, name, 'got ' + a + ' expect ' + b + ' ±' + tol); }
function group(t) { console.log('\n' + t); }

var TH = 30 * D2R; // 拖拽方向 30°

/** 圆心原点、拖到 rEnd=300 的一族基准参数 */
function base(extra) {
  var o = {
    family: 'arch', cx: 0, cy: 0, rEnd: 300, thetaV: TH,
    turns: 1, growth: S.GOLDEN_GROWTH, ccw: true,
    density: 8, arms: 1, mirror: false, pin: null
  };
  for (var k in extra) o[k] = extra[k];
  return o;
}
function maxDev(sol, o) {
  var arm = S.buildArm(sol, o).anchors;
  var truth = S.sampleCurve(sol, o, 60);
  var bz = S.sampleBezier(arm, 24);
  var m = 0;
  // 贝塞尔采样点到真曲线折线的最近距离
  for (var i = 0; i < bz.length; i += 1) {
    var best = Infinity;
    for (var j = 0; j + 1 < truth.length; j += 1) {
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

// ---------------------------------------------------------------- 1. 基本几何
group('1 基本几何');
(function () {
  var sol = S.solve(base({ turns: 3 }));
  near(sol.b, 300 / (TAU * 3), 1e-9, 'arch b = rEnd/Θ');
  var arm = S.buildArm(sol, base({ turns: 3 })).anchors;
  var last = arm[arm.length - 1];
  near(Math.hypot(last.x, last.y), 300, 1e-6, 'arch 外端半径 = rEnd');
  near(S.norm2pi(Math.atan2(last.y, last.x)), TH, 1e-6, 'arch 外端方向 = 拖拽方向');
  var first = arm[0];
  near(Math.hypot(first.x, first.y), 0, 1e-9, 'arch 起点在圆心');

  // 逆时针：θ 增大时极角增大（数学正向），视觉顺时针为正角 ⇒ ccw 时角度递减
  var p0 = S.pointFn(sol, base({ turns: 3 }))(0);
  var p1 = S.pointFn(sol, base({ turns: 3 }))(0.5);
  ok(p1.ang < p0.ang || p1.ang + TAU < p0.ang + TAU, 'ccw 时极角递减');

  // 顺逆时针互为关于拖拽方向的镜像
  var cw = S.buildArm(S.solve(base({ turns: 3, ccw: false })), base({ turns: 3, ccw: false })).anchors;
  var c2 = Math.cos(2 * TH), s2 = Math.sin(2 * TH);
  var hit = 0;
  for (var i = 0; i < Math.min(arm.length, cw.length); i++) {
    var mx = cw[i].x * c2 + cw[i].y * s2, my = cw[i].x * s2 - cw[i].y * c2;
    if (Math.hypot(arm[i].x - mx, arm[i].y - my) < 1e-6) hit++;
  }
  ok(hit === Math.min(arm.length, cw.length), '顺逆时针互为关于拖拽方向的镜像（重合 ' + hit + '/' + arm.length + '）');
})();

// ---------------------------------------------------------------- 2. 三族形状
group('2 三族形状');
(function () {
  var a = S.solve(base({ turns: 2 }));
  // 阿基米德相邻臂间距恒为 2πb
  var pt = S.pointFn(a, base({ turns: 2 }));
  var gap1 = a.b * TAU;
  var r1 = pt(0).x === undefined ? 0 : Math.hypot(pt(0).x - 0, pt(0).y - 0);
  var r2 = Math.hypot(pt(TAU).x, pt(TAU).y);
  near(r2 - r1, gap1, 1e-6, 'arch 每圈半径增量 = 2πb');

  // 费马：r ∝ √θ ⇒ 半径平方与 θ 成正比
  var f = S.solve(base({ family: 'fermat', turns: 2, pin: null }));
  var fp = S.pointFn(f, base({ family: 'fermat', turns: 2 }));
  var q1 = Math.hypot(fp(0.5).x, fp(0.5).y), q2 = Math.hypot(fp(2.0).x, fp(2.0).y);
  near((q2 * q2) / (q1 * q1), 2.0 / 0.5, 1e-6, 'fermat r² ∝ θ');

  // 对数：每圈放大 = growth
  var l = S.solve(base({ family: 'log', turns: 2, growth: S.GOLDEN_GROWTH }));
  var lp = S.pointFn(l, base({ family: 'log', turns: 2, growth: S.GOLDEN_GROWTH }));
  var q0 = 0.3, q1 = 0.3 + TAU;
  near(Math.hypot(lp(q1).x, lp(q1).y) / Math.hypot(lp(q0).x, lp(q0).y), S.GOLDEN_GROWTH, 1e-6, 'log 每圈放大 = growth');
  near(l.A * Math.exp(l.lambda * TAU * 2), 300, 1e-6, 'log 内端 A = rEnd/growth^turns');
})();

// ---------------------------------------------------------------- 3. 臂数与镜像
group('3 臂数与镜像');
(function () {
  var o = base({ turns: 2, arms: 3 });
  var arms = S.buildArms(S.solve(o), o);
  ok(arms.length === 3, '3 臂');
  ok(arms[0].length === arms[1].length && arms[1].length === arms[2].length, '各臂锚点数一致');
  // 臂间是纯旋转 120°
  var mid = Math.floor(arms[0].length / 2);
  var a0 = arms[0][mid], a1 = arms[1][mid];
  var ang = Math.atan2(a1.y, a1.x) - Math.atan2(a0.y, a0.x);
  near(S.norm2pi(ang) * R2D, 120, 1e-6, '0→1 号臂旋转 120°');
  near(Math.hypot(a1.x, a1.y), Math.hypot(a0.x, a0.y), 1e-9, '各臂同半径');

  // 交替镜像：1 号臂应是 0 号臂的镜像（形状相反），2 号臂与 0 号臂同向
  var om = base({ turns: 2, arms: 3, mirror: true });
  var am = S.buildArms(S.solve(om), om);
  function signedArea(arm) {
    var s = 0;
    for (var i = 1; i < arm.length; i++) s += arm[i - 1].x * arm[i].y - arm[i].x * arm[i - 1].y;
    return s;
  }
  ok(signedArea(am[0]) * signedArea(am[1]) < 0, '交替镜像：0/1 号臂绕向相反');
  ok(signedArea(am[0]) * signedArea(am[2]) > 0, '交替镜像：0/2 号臂绕向相同');
  ok(signedArea(S.buildArms(S.solve(o), o)[0]) * signedArea(S.buildArms(S.solve(o), o)[1]) > 0, '不镜像时各臂绕向相同');
})();

// ---------------------------------------------------------------- 4. 中段经过（B 方案）
group('4 中段经过 · B 方案');
(function () {
  var o = base({ turns: 1, pin: { mode: 'mid', rRatio: 0.5, backRad: 30 * D2R } });
  var sol = S.solve(o);
  var s = o.ccw ? -1 : 1;
  var alpha = o.thetaV - s * o.pin.backRad;
  var d = o.pin.rRatio * o.rEnd;
  ok(sol.pin && Math.abs(sol.pin.alpha - alpha) < 1e-12, '钉的极角 α = θv − s·back');
  // 逆时针时钉在 θv+back（因为内端到外端角度递减）
  if (o.ccw) near(S.norm2pi(sol.pin.alpha) , S.norm2pi(o.thetaV + o.pin.backRad), 1e-9, 'ccw 时钉角 = θv+back');
  // 曲线在该角度的半径等于钉距离
  var pt = S.pointFn(sol, o);
  var P = pt(sol.pin.theta);
  near(Math.hypot(P.x, P.y), d, 0.01, 'arch 曲线在钉角处的半径 = d');
  near(sol.pin.residual, 0, 0.01, 'arch 中段经过残差 ≈ 0');
  // 圈数 = back/(1−rRatio)
  near(sol.turns, o.pin.backRad / (1 - o.pin.rRatio) / TAU, 1e-9, 'arch 圈数 = back/(1−r)/2π');

  // 费马
  var of = base({ family: 'fermat', turns: 1, pin: { mode: 'mid', rRatio: 0.6, backRad: 40 * D2R } });
  var sf = S.solve(of);
  var Pf = S.pointFn(sf, of)(sf.pin.theta);
  near(Math.hypot(Pf.x, Pf.y), of.pin.rRatio * of.rEnd, 0.01, 'fermat 过钉');
  near(sf.turns, of.pin.backRad / (1 - 0.36) / TAU, 1e-9, 'fermat 圈数 = back/(1−r²)/2π');

  // 对数：解放大率
  var ol = base({ family: 'log', turns: 3, pin: { mode: 'mid', rRatio: 0.4, backRad: 60 * D2R } });
  var sl = S.solve(ol);
  var Pl = S.pointFn(sl, ol)(sl.pin.theta);
  near(Math.hypot(Pl.x, Pl.y), 0.4 * 300, 0.01, 'log 过钉');
  near(sl.growth, Math.pow(1 / 0.4, TAU / (60 * D2R)), 1e-6, 'log 放大率 = (1/r)^(2π/back)');
  ok(sl.turns >= 1, 'log 圈数被抬到够 >= back');

  // 前提：钉必须在拖拽半径以内
  var bad = S.solve(base({ turns: 1, pin: { mode: 'mid', rRatio: 1.2, backRad: 30 * D2R } }));
  ok(bad.warnings.some(function (w) { return w.code === 'pin-snap'; }), 'rRatio>1 被钳制并告警');

  // 钉在 90% 外缘：arch 圈数应 ≈ 1/(1−0.9)/... 很短
  var outer = S.solve(base({ turns: 1, pin: { mode: 'mid', rRatio: 0.9, backRad: 30 * D2R } }));
  near(outer.turns, (30 * D2R) / 0.1 / TAU, 1e-9, '钉在 90% ⇒ 圈数很短（≈1.33 圈）');
})();

// ---------------------------------------------------------------- 5. 精度与锚点
group('5 精度与锚点');
(function () {
  var cases = [
    ['arch 3圈', base({ turns: 3 })],
    ['arch 0.6圈', base({ turns: 0.617 })],
    ['fermat 2圈', base({ family: 'fermat', turns: 2 })],
    ['log 2圈 黄金', base({ family: 'log', turns: 2 })],
    ['log 0.3圈', base({ family: 'log', turns: 0.3, growth: 2 })],
    ['arch 6圈', base({ turns: 6 })]
  ];
  var rows = [];
  cases.forEach(function (c) {
    var sol = S.solve(c[1]);
    var dev = maxDev(sol, c[1]);
    var n = S.anchorCount(sol, c[1]);
    rows.push([c[0], n.perArm, dev.toFixed(4)]);
    ok(dev <= 0.05, c[0] + ' 最大偏差 ≤ 0.05pt', 'dev=' + dev.toFixed(4));
  });
  console.log('  族/臂长 · 每臂锚点 · 最大偏差(pt)');
  rows.forEach(function (r) { console.log('   ' + r[0] + ' · ' + r[1] + ' · ' + r[2]); });

  // 锚点数随密度单调、随圈数增长
  function cnt(o) { return S.anchorCount(S.solve(o), o).perArm; }
  ok(cnt(base({ turns: 3, density: 12 })) > cnt(base({ turns: 3, density: 8 })), '密度 12 > 8 锚点更多');
  ok(cnt(base({ turns: 6 })) > cnt(base({ turns: 3 })), '圈数加倍锚点更多');
  ok(S.anchorCount(S.solve(base({ arms: 5, turns: 2 })), base({ arms: 5, turns: 2 })).total ===
     5 * cnt(base({ arms: 5, turns: 2 })), '总数 = 每臂 × 臂数');

  // 大尺寸下偏差仍受控（自适应细分应随之增加锚点）
  var big = base({ rEnd: 1200, turns: 3 });
  ok(maxDev(S.solve(big), big) <= 0.05, 'rEnd=1200 时偏差仍 ≤ 0.05pt');
})();

// ---------------------------------------------------------------- 6. 预设往返
group('6 预设往返');
(function () {
  var o = base({ family: 'log', turns: 3.5, arms: 3, mirror: true, density: 12, ccw: false, growth: 2.5 });
  var sol = S.solve(o);
  var p = S.toPreset(sol, o, '测试');
  ok(typeof p.grow === 'number' && typeof p.turns === 'number' && p.dir === 'cw', '预设字段完整');
  ok(Object.keys(p).every(function (k) { return !/^(x|y|cx|cy)$/.test(k); }), '预设不含绝对坐标');
  var o2 = S.presetToOptions(p, { cx: 50, cy: 60, rEnd: 400, thetaV: 1.0 });
  var sol2 = S.solve(o2);
  near(sol2.turns, sol.turns, 1e-6, '往返圈数不变');
  near(sol2.growth, sol.growth, 1e-6, '往返放大率不变');
  ok(o2.arms === 3 && o2.mirror === true && o2.density === 12, '往返臂数/镜像/密度不变');
  // 同一相对几何 ⇒ 锚点形状相似（缩放 rEnd 后形状不变）
  var a1 = S.buildArm(sol, { family: 'log', cx: 0, cy: 0, rEnd: 300, thetaV: 1.0, turns: 3.5, growth: 2.5, ccw: false, density: 12 });
  var a2 = S.buildArm(sol2, o2);
  ok(a1.anchors.length === a2.anchors.length, '缩放后锚点数一致（形状相似）');
})();

// ---------------------------------------------------------------- 7. 输出格式
group('7 SVG 输出');
(function () {
  var o = base({ turns: 2 });
  var arm = S.buildArm(S.solve(o), o).anchors;
  var d = S.toSvgD(arm);
  ok(/^M[-\d.]+ [-\d.]+ C/.test(d), 'SVG d 以 M 开头接 C');
  ok((d.match(/C/g) || []).length === arm.length - 1, 'C 段数 = 锚点数−1');
  ok(d.indexOf('NaN') < 0 && d.indexOf('Infinity') < 0, '无 NaN/Infinity');
})();

// ---------------------------------------------------------------- 8. 末端脱轨
group('8 末端脱轨（tag）');
(function () {
  var o = base({ turns: 3, pin: { mode: 'tag', x: -120, y: 180 } });
  var sol = S.solve(o);
  var arm = S.buildArm(sol, o).anchors;
  var P = sol.pin.P, E = sol.pin.E;
  var last = arm[arm.length - 1];

  ok(sol.pin.mode === 'tag', '解出的钉是 tag 模式');
  near(last.x, P.x, 1e-6, '最后一个锚点 x = 钉');
  near(last.y, P.y, 1e-6, '最后一个锚点 y = 钉');
  near(last.outX, 0, 1e-9, '终点没有出手柄（曲线到此为止）');

  // 形状参数一个都不能动：与同参数无钉版逐项比较
  var o0 = base({ turns: 3 });
  var s0 = S.solve(o0);
  near(sol.turns, s0.turns, 1e-12, '圈数不被钉改动');
  near(sol.thetaEnd, s0.thetaEnd, 1e-12, 'θ 终点不被钉改动');
  near(sol.b, s0.b, 1e-12, '阿基米德 b 不被钉改动');

  // 切点：应该在螺线上，且切掉的弧长约为 20%
  var pt = S.pointFn(sol, o);
  var onCurve = pt(sol.pin.cutTheta);
  near(onCurve.x, E.x, 1e-9, '切点就是螺线上 θ=cutTheta 的点（x）');
  near(onCurve.y, E.y, 1e-9, '切点就是螺线上 θ=cutTheta 的点（y）');
  ok(sol.pin.cutTheta < sol.thetaEnd * 0.95, '切点确实在末端之前');

  // G1：切点出手柄必须与螺线切线同向（叉积≈0、同向）
  var cut = arm[arm.length - 2];
  var tan = pt(sol.pin.cutTheta);
  var hx = cut.outX, hy = cut.outY;
  var cross = hx * tan.dy - hy * tan.dx;
  var dot = hx * tan.dx + hy * tan.dy;
  near(cross / (Math.hypot(hx, hy) * Math.hypot(tan.dx, tan.dy)), 0, 1e-9, '切点处 G1（手柄与切线共线）');
  ok(dot > 0, '手柄朝前而不是朝后');

  // 锚点数：tag 比同参数无钉多一个（自由段终点）
  var n1 = S.anchorCount(sol, o).perArm;
  var n0 = S.anchorCount(s0, o0).perArm;
  ok(n1 === n0 + 1, 'tag 比无钉多 1 个锚点', 'tag=' + n1 + ' 无钉=' + n0);

  // 钉正好落在切点上：退化但不崩，并给告警
  var oDeg = base({ turns: 3 });
  var cutPt = (function () {
    var s1 = S.solve(oDeg);
    return S.pointFn(s1, oDeg)(s1.thetaEnd * 0.8);
  })();
  var oBad = base({ turns: 3, pin: { mode: 'tag', x: cutPt.x, y: cutPt.y } });
  var sBad = S.solve(oBad);
  ok(Array.isArray(sBad.warnings), '退化情形不抛异常');
  var armBad = S.buildArm(sBad, oBad).anchors;
  ok(isFinite(armBad[armBad.length - 1].x), '退化情形终点仍是有限数');

  // 预设往返：只存相对量，缩放后形状一致
  var pr = S.toPreset(sol, o, 'tag试');
  ok(pr.pin && pr.pin.mode === 'tag' && Math.abs(pr.pin.rRatio - Math.hypot(P.x, P.y) / sol.rEnd) < 2e-4, '预设存 rRatio');
  ok(pr.pin.angDeg > -180 && pr.pin.angDeg <= 180, 'angDeg 归一到 (−180,180]');
  var o2 = S.presetToOptions(pr, { cx: 0, cy: 0, rEnd: 300, thetaV: TH });
  near(o2.pin.x, P.x, 0.2, '预设还原的钉 x（容差来自两位小数取整）');
  near(o2.pin.y, P.y, 0.2, '预设还原的钉 y');
  var sol2 = S.solve(o2);
  ok(sol2.pin.mode === 'tag' && Math.abs(sol2.pin.cutTheta - sol.pin.cutTheta) < 1e-9, '还原后切点一致');

  // 每一种曲线族都成立
  ['arch', 'fermat', 'log'].forEach(function (fam) {
    var oo = base({ family: fam, turns: 2, pin: { mode: 'tag', x: 90, y: 140 } });
    var ss = S.solve(oo);
    var aa = S.buildArm(ss, oo).anchors;
    var lp = aa[aa.length - 1];
    near(lp.x, 90, 1e-6, fam + ' 终点落在钉上');
    ok(ss.thetaDraw < ss.thetaEnd, fam + ' 螺线只画到切点');
  });
})();

console.log('\n' + (fail ? '✗' : '✓') + ' ' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('\n失败项：'); fails.forEach(function (f) { console.log(' - ' + f); }); process.exit(1); }
