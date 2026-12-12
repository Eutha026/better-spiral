/*!
 * BetterSpiral · 数学核（纯函数：不碰 DOM、不碰 Adobe）
 * 浏览器 → window.SpiralCore ；Node → module.exports
 *
 * 坐标约定
 *   · 画布 y 向下；角度 0 指向 +x，正向即视觉上的顺时针。
 *   · 曲线在「未旋转系」里是 r(θ)、θ∈[0,Θ]；画布上整体旋转 φ = θv − s·Θ，
 *     使末端落在拖拽方向 θv。
 *   · ccw = true ⇒ s = −1（视觉逆时针）。
 *   · 约束钉用两个与尺寸无关的量描述：rRatio = d/rEnd、backRad = 从末端往回退的角度。
 *     缩放/旋转拖拽时钉跟着走，预设里不存任何绝对坐标。
 *   · 分段：基础网格按「密度×圈数」；费马螺线的基础网格按半径均匀（θ ∝ u²），
 *     避免 θ→0 处 √θ 的尖点；之后每段按误差自适应细分（默认 0.03pt）。
 */
(function (root, factory) {
  // CEP 面板开了 --enable-nodejs，typeof module === 'object' 为真；
  // 所以不能「二选一」——两个都挂，否则 window.SpiralCore 永远是 undefined。
  var api = factory();
  if (root) root.SpiralCore = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : (typeof global !== 'undefined' ? global : this), function () {
  'use strict';

  var TAU = Math.PI * 2;
  var D2R = Math.PI / 180;
  var R2D = 180 / Math.PI;
  var GOLDEN_GROWTH = Math.pow((1 + Math.sqrt(5)) / 2, 4); // ≈ 6.8541
  var DEFAULT_TOL = 0.03;   // pt
  var MAX_SUB = 3;          // 每段最多再切 2^3 次

  function norm2pi(a) { a = a % TAU; if (a < 0) a += TAU; return a; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // ---------------------------------------------------------------- 曲线族
  function makeCurve(sol) {
    var family = sol.family;
    if (family === 'fermat') {
      var A = sol.A;
      return {
        inner: 0,
        r: function (th) { return A * Math.sqrt(th); },
        dr: function (th) { return th <= 1e-12 ? Infinity : A / (2 * Math.sqrt(th)); }
      };
    }
    if (family === 'log') {
      var Al = sol.A, lam = sol.lambda;
      return {
        inner: Al,
        r: function (th) { return Al * Math.exp(lam * th); },
        dr: function (th) { return Al * lam * Math.exp(lam * th); }
      };
    }
    var b = sol.b;
    return {
      inner: 0,
      r: function (th) { return b * th; },
      dr: function () { return b; }
    };
  }

  /**
   * 解形状。o = {
   *   family:'arch'|'fermat'|'log', rEnd, turns, growth, thetaV, ccw,
   *   pin: null | { mode:'mid', rRatio, backRad }
   * }
   * 中段经过（B 方案）：
   *   arch   → 解圈数  Θ = back / (1 − rRatio)
   *   fermat → 解圈数  Θ = back / (1 − rRatio²)
   *   log    → 解放大率 λ = ln(1/rRatio)/back（圈数保持用户的，不够就抬到够）
   */
  function solve(o) {
    var family = o.family === 'fermat' ? 'fermat' : (o.family === 'log' ? 'log' : 'arch');
    var rEnd = o.rEnd > 0 ? o.rEnd : 1;
    var turns = clamp(o.turns || 1, 0.05, 40);
    var growth = clamp(o.growth || GOLDEN_GROWTH, 1.02, 400);
    var warnings = [];
    var pinIn = o.pin && o.pin.mode === 'mid' ? o.pin : null;
    var pinTag = o.pin && o.pin.mode === 'tag' ? o.pin : null;

    var lambda = Math.log(growth) / TAU;
    var thetaEnd = TAU * turns;
    var b = 0, A = 0, pin = null;

    if (pinIn) {
      var rRatio = clamp(pinIn.rRatio, 0.02, 0.985);
      var back = clamp(pinIn.backRad, 1e-4, TAU);
      if (rRatio !== pinIn.rRatio) warnings.push({ code: 'pin-snap', msg: '钉太靠外/太靠里，已收到 ' + (rRatio * 100).toFixed(1) + '% 半径' });

      if (family === 'arch') {
        thetaEnd = back / (1 - rRatio);
        if (thetaEnd > TAU * 40) { thetaEnd = TAU * 40; warnings.push({ code: 'turns-cap', msg: '钉太靠外端，圈数会超过 40，已封顶' }); }
        turns = thetaEnd / TAU;
        b = rEnd / thetaEnd;
      } else if (family === 'fermat') {
        thetaEnd = back / (1 - rRatio * rRatio);
        if (thetaEnd > TAU * 40) { thetaEnd = TAU * 40; warnings.push({ code: 'turns-cap', msg: '钉太靠外端，圈数会超过 40，已封顶' }); }
        turns = thetaEnd / TAU;
        A = rEnd / Math.sqrt(thetaEnd);
      } else {
        lambda = Math.log(1 / rRatio) / back;
        growth = Math.exp(lambda * TAU);
        if (!isFinite(growth) || growth > 400) { growth = 400; lambda = Math.log(growth) / TAU; warnings.push({ code: 'growth-cap', msg: '钉的位置要求每圈放大超过 400 倍，已封顶' }); }
        if (thetaEnd < back + 1e-9) {
          turns = Math.ceil((back + 1e-9) / TAU * 4) / 4;
          thetaEnd = TAU * turns;
          warnings.push({ code: 'turns-raised', msg: '圈数不够到钉，已抬到 ' + turns.toFixed(2) + ' 圈' });
        }
        A = rEnd * Math.exp(-lambda * thetaEnd);
      }

      var thetaPin = thetaEnd - back;
      pin = {
        mode: 'mid', rRatio: rRatio, backRad: back,
        d: rRatio * rEnd, theta: thetaPin,
        alpha: o.thetaV - (o.ccw ? -1 : 1) * back,
        residual: 0
      };
    } else {
      if (family === 'arch') b = rEnd / thetaEnd;
      else if (family === 'fermat') A = rEnd / Math.sqrt(thetaEnd);
      else A = rEnd * Math.exp(-lambda * thetaEnd);
    }

    var sol = {
      family: family, turns: turns, thetaEnd: thetaEnd, rEnd: rEnd,
      growth: growth, lambda: lambda, b: b, A: A,
      pin: pin, warnings: warnings, rInner: 0
    };
    var cv = makeCurve(sol);
    sol.rInner = cv.inner;
    sol._curve = cv;

    // —— 末端脱轨：螺线一个参数都不动，只把末端一小段换成一段三次贝塞尔去够钉。
    // 0.5.1 多钉：o.pins 是每臂一份的钉输入（都在臂 0 坐标系里），各解一次
    var pinList = (o.pins && o.pins.length) ? o.pins : (pinTag ? [pinTag] : null);
    if (pinList) {
      sol.pins = [];
      for (var pkI = 0; pkI < pinList.length; pkI++) {
        var one = pinList[pkI];
        sol.pins.push(one && one.mode === 'tag' ? solveTag(sol, o, one, warnings) : null);
      }
      var ai = o.pinIdx || 0;
      sol.pin = sol.pins[ai] || sol.pins[0] || null;
    }
    sol.thetaDraw = sol.pin && sol.pin.mode === 'tag' ? sol.pin.cutTheta : thetaEnd;

    if (pin) {
      var rr = cv.r(pin.theta);
      pin.residual = Math.abs(rr - pin.d);
      if (pin.residual > 0.01) warnings.push({ code: 'pin-miss', msg: '钉偏差 ' + pin.residual.toFixed(2) + ' pt' });
    }
    return sol;
  }

  // ---- 末端脱轨 ------------------------------------------------------
  // 弧长（数值积分；本文件里只用于「切掉末端多少」，精度无所谓）
  function arcLen(cv, th0, th1, n) {
    n = n || 120;
    var sp = function (u) { var r = cv.r(u), d = cv.dr(u); return isFinite(d) ? Math.hypot(r, d) : r; };
    var s = 0, prev = th0;
    for (var i = 1; i <= n; i++) {
      var u = th0 + (th1 - th0) * i / n;
      s += 0.5 * (sp(prev) + sp(u)) * (u - prev);
      prev = u;
    }
    return s;
  }
  // 找 θ，使 [θ, thetaEnd] 这段弧长占全长的 frac
  function cutByArc(cv, thetaEnd, frac) {
    var total = arcLen(cv, 0, thetaEnd);
    // 0.10.6：上限不再钳 0.5（用户：「脱钉点可以在整条臂上自由滑动」）。
    // 只留一个正下限防除零，其余交给几何自己去退化。
    var want = total * clamp(frac, 1e-4, 0.995);   // 要切掉的长度
    var lo = 0, hi = thetaEnd;
    for (var i = 0; i < 40; i++) {
      var mid = (lo + hi) / 2;
      if (arcLen(cv, mid, thetaEnd) > want) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /**
   * pin = { mode:'tag', x, y, cutFrac? }
   * 返回 { mode:'tag', P, E, C1, C2, cutTheta, cutFrac, d }
   * 手柄规则：出端沿螺线切线（G1 接续），入端沿弦（钉不往外翘）。
   */
  function solveTag(sol, o, pinIn, warnings) {
    var cv = sol._curve;
    var cx = o.cx || 0, cy = o.cy || 0;
    var s = o.ccw ? -1 : 1;
    var phi = o.thetaV - s * sol.thetaEnd;
    var pt = function (th) {
      var rr = cv.r(th), a = phi + s * th;
      var dd = cv.dr(th);
      return { x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a),
               dx: dd * Math.cos(a) - s * rr * Math.sin(a),
               dy: dd * Math.sin(a) + s * rr * Math.cos(a) };
    };

    var frac = clamp(pinIn.cutFrac == null ? 0.2 : pinIn.cutFrac, 1e-4, 0.995);
    var cutTheta = cutByArc(cv, sol.thetaEnd, frac);
    // 0.5.11：以前钳在 0.9·thetaEnd，于是 frac<~0.1 全落在同一个点上（平台）——
    // 自动选点把 E 停在边界后，往外拖一点反应都没有。放到 0.999 让最末段可拖。
    if (cutTheta > sol.thetaEnd * 0.999) { cutTheta = sol.thetaEnd * 0.999; }

    var E = pt(cutTheta);
    var tE = Math.hypot(E.dx, E.dy);
    var ux = tE > 1e-9 ? E.dx / tE : 1, uy = tE > 1e-9 ? E.dy / tE : 0;

    var P = { x: pinIn.x, y: pinIn.y };
    var dx = P.x - E.x, dy = P.y - E.y;
    var d = Math.hypot(dx, dy);
    if (!(d > 1e-6)) {                       // 钉正好落在切点上：退化成不切
      warnings.push({ code: 'tag-degenerate', msg: '钉就在螺线上，末端不用改写' });
      P = { x: E.x + ux * 1e-3, y: E.y + uy * 1e-3 };
      d = 1e-3;
    }
    // 手柄：默认沿切线出手 / 沿弦入钉，各取 d/3；
    // 用户可以拽（c1/c2 = {k: 长度/d, ang: 相对默认方向的角度}），拽出来的值原样进预设。
    // 切点端手柄恒为 G1：长度 d/3、方向就是螺线切线，不接受外部调节
    var c2 = pinIn.c2 || {};
    // 0.5.8：面板可以直传手柄的绝对坐标（臂 0 帧），这里换算成核自己的 (k, ang)。
    // 基准与下面 C2 = P + rot(b2, a2) * d * k2 完全一致，所以换算不改变几何。
    if (pinIn.c2Abs) {
      var ax0 = pinIn.c2Abs.x - P.x, ay0 = pinIn.c2Abs.y - P.y;
      var al0 = Math.hypot(ax0, ay0);
      var bx0 = -dx / d, by0 = -dy / d;
      c2 = { k: al0 / d, ang: Math.atan2(bx0 * ay0 - by0 * ax0, bx0 * ax0 + by0 * ay0) };
    }
    var k1 = 1 / 3;
    // 0.1.19：长度上下限放开（曲线怎样是用户的自由），只挡住负数
    var k2 = c2.k == null ? 1 / 3 : Math.max(0, c2.k);
    var a1 = 0, a2 = c2.ang || 0;
    var d1x = ux * Math.cos(a1) - uy * Math.sin(a1);
    var d1y = ux * Math.sin(a1) + uy * Math.cos(a1);
    var b2x = -dx / d, b2y = -dy / d;                 // 入钉基准方向：由钉指回切点
    var d2x = b2x * Math.cos(a2) - b2y * Math.sin(a2);
    var d2y = b2x * Math.sin(a2) + b2y * Math.cos(a2);
    var L1 = d * k1, L2 = d * k2;
    var C1 = { x: E.x + d1x * L1, y: E.y + d1y * L1 };
    var C2 = { x: P.x + d2x * L2, y: P.y + d2y * L2 };

    return { mode: 'tag', P: P, E: { x: E.x, y: E.y }, C1: C1, C2: C2,
             tanE: { x: ux, y: uy }, k1: k1, k2: k2, a1: a1, a2: a2,
             cutTheta: cutTheta, cutFrac: frac, d: d };
  }

  // ---------------------------------------------------------------- 几何
  function pointFn(sol, o) {
    var s = o.ccw ? -1 : 1;
    var cv = sol._curve;
    var phi = o.thetaV - s * sol.thetaEnd;
    var cx = o.cx || 0, cy = o.cy || 0;
    return function (th) {
      var rr = cv.r(th), a = phi + s * th;
      var ca = Math.cos(a), sa = Math.sin(a);
      var dd = cv.dr(th);
      var finite = isFinite(dd);
      return {
        x: cx + rr * ca, y: cy + rr * sa,
        ang: a,
        dx: finite ? dd * ca - s * rr * sa : rr * ca,
        dy: finite ? dd * sa + s * rr * ca : rr * sa,
        inf: !finite
      };
    };
  }

  function handleK(h) { return (4 / 3) * Math.tan(h / 4); }

  function cubicAt(p0, c1, c2, p1, t) {
    var u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x,
      y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y
    };
  }

  /** 单段三次 vs 真曲线的最大偏差（用 7 点互测，够用且便宜）。 */
  function segDev(pt, th0, th1) {
    var h = th1 - th0;
    var P0 = pt(th0), P1 = pt(th1);
    var K = handleK(h);
    var c1 = { x: P0.x + P0.dx * K, y: P0.y + P0.dy * K };
    var c2 = { x: P1.x - P1.dx * K, y: P1.y - P1.dy * K };
    var truth = [], m = 0;
    for (var i = 0; i <= 6; i++) truth.push(pt(th0 + h * i / 6));
    for (var j = 1; j <= 6; j++) {
      var q = cubicAt(P0, c1, c2, P1, j / 6);
      var best = Infinity;
      for (var k = 0; k < 6; k++) {
        var a = truth[k], b2 = truth[k + 1];
        var vx = b2.x - a.x, vy = b2.y - a.y, wx = q.x - a.x, wy = q.y - a.y;
        var L2 = vx * vx + vy * vy;
        var t = L2 > 0 ? clamp((wx * vx + wy * vy) / L2, 0, 1) : 0;
        best = Math.min(best, Math.hypot(q.x - (a.x + vx * t), q.y - (a.y + vy * t)));
      }
      m = Math.max(m, best);
    }
    return m;
  }

  /** θ 断点：基础网格 + 误差自适应细分。 */
  function breaks(sol, o, thEnd) {
    // 0.5.1 多钉：每条臂的截断角不同，所以 thEnd 由调用方给
    if (thEnd == null) thEnd = sol.thetaDraw != null ? sol.thetaDraw : sol.thetaEnd;
    // 0.10.11：段数按**这条臂实际画出来的圈数**算（thEnd/TAU），不是按设定圈数。
    // 以前切点压得很小、只留一小段弧时，仍然按整条螺线的圈数生成锚点，
    // 于是几十个锚点挤在几 pt 的弧上（用户 2026-12-13 报的「压小了锚点还在」）。
    var turnsDrawn = Math.max(1e-6, thEnd / TAU);
    var nSeg = Math.min(400, Math.max(2, Math.round((o.density || 8) * turnsDrawn)));
    var out = [0];
    var i;
    if (sol.family === 'fermat') {           // 半径均匀：θ ∝ u²
      for (i = 1; i <= nSeg; i++) out.push(thEnd * (i / nSeg) * (i / nSeg));
    } else {
      for (i = 1; i <= nSeg; i++) out.push(thEnd * i / nSeg);
    }
    var tol = o.tol === undefined ? DEFAULT_TOL : o.tol;
    if (!(tol > 0)) return out;
    var pt = pointFn(sol, o);
    var res = [out[0]], budget = nSeg * 4;
    for (i = 1; i < out.length; i++) {
      var th0 = out[i - 1], th1 = out[i];
      var stack = [[th0, th1, 0]];
      while (stack.length) {
        var seg = stack.pop();
        var a = seg[0], c = seg[1], depth = seg[2];
        if (depth < MAX_SUB && res.length + stack.length < budget && segDev(pt, a, c) > tol) {
          var mid = (a + c) / 2;
          stack.push([mid, c, depth + 1]);
          stack.push([a, mid, depth + 1]);
        } else {
          res.push(c);
        }
      }
    }
    return res;
  }

  /**
   * 一条臂的锚点（画布绝对坐标）。in/out 是相对锚点的手柄向量。
   * 返回 { anchors, thetas }
   */
  function buildArm(sol, o, pinSol, thDraw) {
    // 0.5.1 多钉：pinSol / thDraw 由 buildArms 按臂给；不给就退回单钉
    var br = breaks(sol, o, thDraw);
    var pt = pointFn(sol, o);
    var n = br.length - 1;
    var P = [], i;
    for (i = 0; i <= n; i++) P.push(pt(br[i]));

    var anchors = [];
    for (i = 0; i <= n; i++) {
      var p = P[i], inX = 0, inY = 0, outX = 0, outY = 0;
      if (i < n) {
        var h1 = br[i + 1] - br[i];
        var chord1 = Math.hypot(P[i + 1].x - p.x, P[i + 1].y - p.y);
        outX = p.dx * handleK(h1); outY = p.dy * handleK(h1);
        var l1 = Math.hypot(outX, outY);
        if (l1 > chord1 * 0.55 && l1 > 0) { outX *= chord1 * 0.55 / l1; outY *= chord1 * 0.55 / l1; }
      }
      if (i > 0) {
        var h0 = br[i] - br[i - 1];
        var chord0 = Math.hypot(p.x - P[i - 1].x, p.y - P[i - 1].y);
        inX = -p.dx * handleK(h0); inY = -p.dy * handleK(h0);
        var l0 = Math.hypot(inX, inY);
        if (l0 > chord0 * 0.55 && l0 > 0) { inX *= chord0 * 0.55 / l0; inY *= chord0 * 0.55 / l0; }
      }
      anchors.push({ x: p.x, y: p.y, inX: inX, inY: inY, outX: outX, outY: outY });
    }
    // 末端脱轨：最后一个锚点就是切点 E，它的出手柄改用贝塞尔的 C1，再补一个终点锚 P。
    var pinUse = pinSol === undefined ? sol.pin : pinSol;
    if (pinUse && pinUse.mode === 'tag') {
      var tg = pinUse, lastA = anchors[anchors.length - 1];
      lastA.outX = tg.C1.x - lastA.x;
      lastA.outY = tg.C1.y - lastA.y;
      var inX = tg.C2.x - tg.P.x, inY = tg.C2.y - tg.P.y;
      // 落笔层兜底：手柄长度为零时 Ai 会当成「无切线」画成尖角，补 0.01pt（肉眼不可见）
      if (Math.abs(inX) + Math.abs(inY) < 1e-4) {
        var ux = tg.P.x - tg.E.x, uy = tg.P.y - tg.E.y;
        var ul = Math.hypot(ux, uy) || 1;
        inX = ux / ul * 0.01; inY = uy / ul * 0.01;
      }
      anchors.push({ x: tg.P.x, y: tg.P.y,
                     inX: inX, inY: inY, outX: 0, outY: 0 });
    }
    return { anchors: anchors, thetas: br };
  }

  // ---- 变换
  function rotPoint(a, beta, cx, cy) {
    var ca = Math.cos(beta), sa = Math.sin(beta);
    return {
      x: cx + (a.x - cx) * ca - (a.y - cy) * sa,
      y: cy + (a.x - cx) * sa + (a.y - cy) * ca,
      inX: a.inX * ca - a.inY * sa, inY: a.inX * sa + a.inY * ca,
      outX: a.outX * ca - a.outY * sa, outY: a.outX * sa + a.outY * ca
    };
  }
  function mirrorPoint(a, psi, cx, cy) {
    var c2 = Math.cos(2 * psi), s2 = Math.sin(2 * psi);
    var dx = a.x - cx, dy = a.y - cy;
    return {
      x: cx + dx * c2 + dy * s2,
      y: cy + dx * s2 - dy * c2,
      inX: a.inX * c2 + a.inY * s2, inY: a.inX * s2 - a.inY * c2,
      outX: a.outX * c2 + a.outY * s2, outY: a.outX * s2 - a.outY * c2
    };
  }

  /**
   * 全部臂。交替镜像：奇号臂 = 0 号臂关于「0/1 号槽角平分线」镜像，再转到自己的槽。
   */
  function buildArms(sol, o) {
    var n = Math.max(1, Math.round(o.arms || 1));
    var psi = o.thetaV + Math.PI / n;
    var cx = o.cx || 0, cy = o.cy || 0;
    var pinsA = sol.pins && sol.pins.length ? sol.pins : null;
    var out = [];
    for (var i = 0; i < n; i++) {
      // 每条臂先在自己那份钉上解出尾巴（仍在臂 0 坐标系），再整体做镜像/旋转
      var pk = pinsA ? (pinsA[i] || pinsA[0]) : sol.pin;
      var th = pk && pk.mode === 'tag' ? pk.cutTheta : sol.thetaEnd;
      var base = buildArm(sol, o, pk, th).anchors;
      var arm;
      if (o.mirror && n > 1 && (i % 2 === 1)) {
        arm = base.map(function (a) { return mirrorPoint(a, psi, cx, cy); });
        arm = arm.map(function (a) { return rotPoint(a, TAU * (i - 1) / n, cx, cy); });
      } else {
        arm = base.map(function (a) { return rotPoint(a, TAU * i / n, cx, cy); });
      }
      out.push(arm);
    }
    return out;
  }

  // ---------------------------------------------------------------- 输出
  function toSvgD(anchors) {
    if (!anchors.length) return '';
    var d = 'M' + fmt(anchors[0].x) + ' ' + fmt(anchors[0].y);
    for (var i = 1; i < anchors.length; i++) {
      var a = anchors[i - 1], b = anchors[i];
      d += ' C' + fmt(a.x + a.outX) + ' ' + fmt(a.y + a.outY) +
           ' ' + fmt(b.x + b.inX) + ' ' + fmt(b.y + b.inY) +
           ' ' + fmt(b.x) + ' ' + fmt(b.y);
    }
    return d;
  }
  function fmt(v) { return (Math.round(v * 1000) / 1000).toString(); }

  /** 采真实曲线的稠密折线（验证用）。 */
  function sampleCurve(sol, o, perSegment) {
    var pt = pointFn(sol, o);
    var thEnd = sol.thetaDraw != null ? sol.thetaDraw : sol.thetaEnd;
    var nSeg = Math.max(3, Math.round((o.density || 8) * sol.turns));
    var n = nSeg * (perSegment || 40);
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var p = pt(thEnd * i / n);
      pts.push({ x: p.x, y: p.y });
    }
    return pts;
  }

  /** 沿贝塞尔链稠密采样（验证用）。 */
  function sampleBezier(anchors, perSegment) {
    var n = perSegment || 16, pts = [];
    for (var i = 1; i < anchors.length; i++) {
      var a = anchors[i - 1], b = anchors[i];
      var p0 = { x: a.x, y: a.y }, c1 = { x: a.x + a.outX, y: a.y + a.outY };
      var c2 = { x: b.x + b.inX, y: b.y + b.inY }, p1 = { x: b.x, y: b.y };
      for (var k = 0; k < n; k++) pts.push(cubicAt(p0, c1, c2, p1, k / n));
    }
    pts.push({ x: anchors[anchors.length - 1].x, y: anchors[anchors.length - 1].y });
    return pts;
  }

  /** 给定 θ，返回「从该点到末端」占全长多少（面板拖动切点用）。 */
  function cutFracAtTheta(sol, theta) {
    var cv = sol._curve;
    var total = arcLen(cv, 0, sol.thetaEnd);
    if (!(total > 0)) return 0.2;
    var rest = arcLen(cv, Math.max(0, Math.min(theta, sol.thetaEnd)), sol.thetaEnd);
    return clamp(rest / total, 1e-4, 0.995);
  }

  /** 锚点数（需要 sol，因为圈数可能被钉解出）。 */
  function anchorCount(sol, o) {
    var nA = Math.max(1, Math.round(o.arms || 1)), total = 0;
    var pinsA = sol.pins && sol.pins.length ? sol.pins : null;
    for (var i = 0; i < nA; i++) {
      var pk = pinsA ? (pinsA[i] || pinsA[0]) : sol.pin;
      var th = pk && pk.mode === 'tag' ? pk.cutTheta : sol.thetaEnd;
      total += breaks(sol, o, th).length + (pk && pk.mode === 'tag' ? 1 : 0);
    }
    return { perArm: Math.round(total / nA), total: total };
  }

  // ---------------------------------------------------------------- 预设
  function toPreset(sol, o, name) {
    var pinOut = null;
    if (sol.pin && sol.pin.mode === 'tag') {
      var cx0 = o.cx || 0, cy0 = o.cy || 0;
      var rr = Math.hypot(sol.pin.P.x - cx0, sol.pin.P.y - cy0) / sol.rEnd;
      var ang = (Math.atan2(sol.pin.P.y - cy0, sol.pin.P.x - cx0) - o.thetaV) * R2D;
      ang = ((ang + 540) % 360) - 180;                       // 归到 (−180,180]
      pinOut = {
        mode: 'tag',
        rRatio: Math.round(rr * 10000) / 10000,
        angDeg: Math.round(ang * 100) / 100,
        cutFrac: sol.pin.cutFrac
      };
    } else if (sol.pin) {
      pinOut = {
        mode: 'mid',
        rRatio: Math.round(sol.pin.rRatio * 10000) / 10000,
        backDeg: Math.round(sol.pin.backRad * R2D * 100) / 100
      };
    }
    return {
      v: 1,
      name: name || '',
      family: sol.family,
      grow: Math.round(sol.growth * 1000) / 1000,
      turns: Math.round(sol.turns * 1000) / 1000,
      arms: Math.max(1, Math.round(o.arms || 1)),
      density: o.density || 8,
      mirror: !!o.mirror,
      dir: o.ccw ? 'ccw' : 'cw',
      pin: pinOut
    };
  }

  function presetToOptions(p, drag) {
    return {
      family: p.family,
      cx: drag.cx, cy: drag.cy,
      rEnd: drag.rEnd, thetaV: drag.thetaV,
      turns: p.turns,
      growth: p.grow,
      ccw: p.dir !== 'cw',
      density: p.density,
      arms: p.arms,
      mirror: !!p.mirror,
      pin: !p.pin ? null : (p.pin.mode === 'tag' ? {
        mode: 'tag',
        x: drag.cx + Math.cos(drag.thetaV + p.pin.angDeg * D2R) * p.pin.rRatio * drag.rEnd,
        y: drag.cy + Math.sin(drag.thetaV + p.pin.angDeg * D2R) * p.pin.rRatio * drag.rEnd,
        cutFrac: p.pin.cutFrac
      } : { mode: 'mid', rRatio: p.pin.rRatio, backRad: p.pin.backDeg * D2R })
    };
  }

  return {
    TAU: TAU, D2R: D2R, R2D: R2D, GOLDEN_GROWTH: GOLDEN_GROWTH, DEFAULT_TOL: DEFAULT_TOL,
    norm2pi: norm2pi, clamp: clamp,
    solve: solve, buildArm: buildArm, buildArms: buildArms, breaks: breaks, pointFn: pointFn,
    toSvgD: toSvgD, sampleCurve: sampleCurve, sampleBezier: sampleBezier,
    rotPoint: rotPoint, mirrorPoint: mirrorPoint,
    anchorCount: anchorCount, toPreset: toPreset, presetToOptions: presetToOptions,
    arcLen: arcLen, cutFracAtTheta: cutFracAtTheta
  };
});
