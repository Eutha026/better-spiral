# -*- coding: utf-8 -*-
"""0.1.16：手势收敛（整条=平移、外端=缩放+旋转）+ 双击=钉 + 删三个入口 + ⤢ 按钮。"""
import sys, pathlib

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
edits = []   # (path, old, new)

# ---------------------------------------------------------------- main.js
J = "js/main.js"

edits.append((J, """function paintPin(o) {
  var pinEl = $('pin-bar'), infoEl = $('row-pininfo'), stateEl = $('pin-state');
  pinEl.hidden = st.pinMode === 'none';
  if (st.pinMode === 'none') { infoEl.hidden = true; return; }
  var kindTxt = st.pinKind === 'rel' ? '相对' : '绝对';
  stateEl.textContent = st.adjust
    ? (st.pinMode === 'tag' ? '调节中 · 点/拖画布改切点与手柄' : '调节中 · 点画布改钉')
    : (st.pin ? ('已钉（' + kindTxt + '）· 跟随 ' + st.arms + ' 条臂') : '未钉');
  stateEl.classList.toggle('ok', !!st.pin);
  $('btn-pin').textContent = st.adjust ? '完成调节' : '开始调节';
  $('btn-pin').classList.toggle('on', !!st.adjust);
  if (st.pin && st.pinMode === 'mid' && o && TMP.sol && TMP.sol.pin) {
    infoEl.hidden = false;
    $('lb-pininfo').textContent = '距末端 ' + num(TMP.sol.pin.backRad * R2D, 1) + '° · 半径 ' + num(TMP.sol.pin.rRatio * 100, 1) + '%';
  } else if (st.pin && st.pinMode === 'end' && st.center) {
    infoEl.hidden = false;
    var d = Math.hypot(st.pin.x - st.center.x, st.pin.y - st.center.y);
    $('lb-pininfo').textContent = '末端半径 ' + num(d, 1) + ' pt';
  } else if (st.pin && st.pinMode === 'tag') {
    infoEl.hidden = false;
    $('lb-pininfo').textContent = '末端 ' + Math.round((st.cutFrac || 0.2) * 100) + '% 已改成贝塞尔';
  } else {
    infoEl.hidden = true;
  }""", """function paintPin(o) {
  var infoEl = $('row-pininfo'), kindRow = $('row-pinkind');
  if (kindRow) kindRow.hidden = !(st.pinMode === 'tag' && st.adjust);
  if (st.pinMode === 'none' || !st.pin) { infoEl.hidden = true; return; }
  infoEl.hidden = false;
  var pct = Math.round((st.cutFrac || 0.2) * 100);
  $('lb-pininfo').textContent = st.pinKind === 'abs'
    ? ('绝对钉 · 尾巴 ' + pct + '% 由它解出')
    : ('相对钉 · 末端 ' + pct + '% 已改成贝塞尔');"""))

edits.append((J, """  var d = s2d(e.clientX - r.left, e.clientY - r.top);

  // 调节态：一切点击都归钉；先判断抓到了哪个抓手""", """  var d = s2d(e.clientX - r.left, e.clientY - r.top);

  // 双击的第二下不参与拖拽判定（否则 1–2px 抖动会被当成拖动）
  if (e.detail >= 2) { drag = null; dragGrip = null; return; }

  // 调节态：一切点击都归钉；先判断抓到了哪个抓手"""))

edits.append((J, """  if (st.pick === 'pin') {
    setPinAt(d); st.pick = null;
    $('cv').style.cursor = 'default';
    draw(); return;
  }

  // 已有螺线：拖圆心 = 整体平移；拖其他位置 = 调半径与朝向；单击空白 = 什么都不做
  var has = !!(st.center && st.rEnd);
  if (has && centerHit(d)) {
    drag = { mode: 'move', had: true, x: d.x, y: d.y, moved: false,
             c0: { x: st.center.x, y: st.center.y } };
    $('cv').style.cursor = 'move';
    return;
  }
  drag = { mode: 'size', had: has, x: d.x, y: d.y, moved: false };""", """  // 已有螺线：整条 = 平移；外端 = 缩放+旋转；单击空白 = 什么都不做
  var has = !!(st.center && st.rEnd);
  if (has) {
    var oh = outerPt();
    if (oh && Math.hypot(d.x - oh.x, d.y - oh.y) * view.scale <= 12) {
      drag = { mode: 'scale', had: true, x: d.x, y: d.y, moved: false,
               c0: { x: st.center.x, y: st.center.y }, r0: st.rEnd, thv0: st.thetaV,
               d0: Math.max(1, Math.hypot(oh.x - st.center.x, oh.y - st.center.y)),
               a0: Math.atan2(oh.y - st.center.y, oh.x - st.center.x) };
      $('cv').style.cursor = 'crosshair';
      return;
    }
    if (centerHit(d) || distToArms(d) * view.scale <= 8) {
      drag = { mode: 'move', had: true, x: d.x, y: d.y, moved: false,
               c0: { x: st.center.x, y: st.center.y } };
      $('cv').style.cursor = 'move';
      return;
    }
  }
  drag = { mode: 'size', had: has, x: d.x, y: d.y, moved: false };"""))

edits.append((J, """  if (drag.mode === 'move') {
    st.center = { x: drag.c0.x + (d.x - drag.x), y: drag.c0.y + (d.y - drag.y) };
    draw(); return;
  }""", """  if (drag.mode === 'move') {
    st.center = { x: drag.c0.x + (d.x - drag.x), y: drag.c0.y + (d.y - drag.y) };
    draw(); return;
  }

  if (drag.mode === 'scale') {
    var sdx = d.x - st.center.x, sdy = d.y - st.center.y;
    var sdist = Math.hypot(sdx, sdy);
    if (sdist < 1) return;
    if (!e.altKey) st.rEnd = Math.max(1, drag.r0 * sdist / drag.d0);
    if (!e.shiftKey) st.thetaV = drag.thv0 + (Math.atan2(sdy, sdx) - drag.a0);
    materializePin();
    draw(); return;
  }"""))

edits.append((J, """  st.rEnd = dist; st.thetaV = Math.atan2(dy, dx);
  // 绝对钉 + 末端收在：钉就是外端，拖大小等于拖钉（唯一的退化格，两种写法等价）
  if (st.pinMode === 'end' && st.pinKind === 'abs') st.pin = { x: d.x, y: d.y };
  materializePin();""", """  st.rEnd = dist; st.thetaV = Math.atan2(dy, dx);
  materializePin();"""))

edits.append((J, """  cv.addEventListener('dblclick', function () { fitView(); });""", """  cv.addEventListener('dblclick', function (e) {
    e.preventDefault();
    var r0 = cv.getBoundingClientRect();
    // 调节态里双击任意处 = 退出（钉保留）
    if (st.adjust) { exitAdjust(); return; }
    // 已有钉：双击任意处都进调节态
    if (st.pinMode === 'tag' && st.pin) { enterAdjust(); return; }
    if (!st.center || !st.rEnd) return;
    // 没有钉：在双击处召唤一个，并直接进调节态
    var d = s2d(e.clientX - r0.left, e.clientY - r0.top);
    d.x = clamp(d.x, AB.left + 2, AB.right - 2);
    d.y = clamp(d.y, AB.top + 2, AB.bottom - 2);
    st.pinMode = 'tag';
    st.pin = { x: d.x, y: d.y };
    st.pinRel = st.pinKind === 'abs' ? null : pinToRel(st.pin);
    enterAdjust();
    toast('已在双击处落钉 · 双击任意处退出');
  });"""))

edits.append((J, """  var swp = $('sw-pin');
  if (swp) {
    swp.classList.toggle('on', st.pinMode === 'tag');
    swp.querySelector('.lbl').textContent = st.pinMode === 'tag' ? '开' : '关';
  }
  setPills($('seg-pinkind'), st.pinKind);
  var pkRow = $('seg-pinkind') && $('seg-pinkind').parentNode;
  if (pkRow) pkRow.hidden = (st.pinMode === 'none');""", """  setPills($('seg-pinkind'), st.pinKind);"""))

edits.append((J, """  $('sw-pin').addEventListener('click', function () {
    st.pinMode = (st.pinMode === 'tag') ? 'none' : 'tag';
    st.adjust = false;
    $('cv').style.cursor = 'default';
    if (st.pinMode === 'none') { st.pin = null; st.pinRel = null; st.pendingPin = null; }
    else if (st.pin && st.center && st.rEnd) st.pinRel = pinToRel(st.pin);
    syncUI(); draw();
  });
  $('seg-pinkind').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    setPinKind(b.getAttribute('data-v'));
  });
  $('btn-pin').addEventListener('click', function () {
    if (st.pinMode === 'none') { toast('先选一个钉模式'); return; }
    if (!st.center) { toast('先在预览上点一下定圆心'); return; }
    if (!st.rEnd) { toast('先拖一下定大小'); return; }
    st.adjust = !st.adjust;
    st.pick = null;
    $('cv').style.cursor = st.adjust ? 'crosshair' : 'default';
    syncUI(); draw();
  });""", """  $('seg-pinkind').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    setPinKind(b.getAttribute('data-v'));
  });
  $('btn-fit').addEventListener('click', function () { fitView(); draw(); });"""))

edits.append((J, """  if (st.adjust) {
    st.adjust = false; st.pick = null; st.grip = null; dragGrip = null;
    $('cv').style.cursor = 'default';
    syncUI(); draw();
    return;
  }""", """  if (st.adjust) { exitAdjust(); return; }"""))

edits.append((J, """  if (kk !== 'Escape' && kk !== 'Esc') return;""", """  if (kk === 'Backspace') {
    if (st.adjust) { ev.preventDefault(); exitAdjust(); toast('已退出调节'); }
    return;
  }
  if (kk === 'Delete' || kk === 'Del') {
    if (st.pinMode === 'tag' && st.pin) {
      ev.preventDefault();
      st.pin = null; st.pinRel = null; st.pendingPin = null; st.pinMode = 'none';
      exitAdjust(); toast('已删除钉');
    }
    return;
  }
  if (kk !== 'Escape' && kk !== 'Esc') return;"""))

edits.append((J, """    st.ref = d; st.refOn = true; refInfo();
    fitView();""", """    st.ref = d; st.refOn = true; refInfo();"""))

edits.append((J, """function centerHit(d) {""", """/** 外端抓手：相对钉画在钉上（P），绝对钉画在切点 E（钉是固定标记） */
function outerPt() {
  if (!st.center || !st.rEnd) return null;
  if (st.pinMode === 'tag' && st.pin) {
    if (st.pinKind === 'abs' && TMP.sol && TMP.sol.pin && TMP.sol.pin.mode === 'tag') return TMP.sol.pin.E;
    return st.pin;
  }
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
  var oh = outerPt();
  if (oh && !st.adjust) {
    var p = d2s(oh.x, oh.y);
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, TAU);
    ctx.fillStyle = '#3f8cff'; ctx.fill();
    ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 6.5, 0, TAU); ctx.stroke();
  }
}
function centerHit(d) {"""))

edits.append((J, """  // 圆心
  var cs = d2s(o.cx, o.cy);
  cross(ctx, cs.x, cs.y, 8, '#e06c75');""", """  // 圆心与外端抓手
  paintHandles(o);"""))

edits.append((J, """  $('applyChk').textContent = 'JS 0.1.15 已加载 · Ctrl+Enter 应用 · Ctrl+R 刷新选区';""",
              """  $('applyChk').textContent = 'JS 0.1.16 已加载 · Ctrl+Enter 应用 · Ctrl+R 刷新选区';"""))

edits.append((J, """  setPinKind: setPinKind, d2s: d2s, s2d: s2d, centerHit: centerHit };""",
              """  setPinKind: setPinKind, d2s: d2s, s2d: s2d, centerHit: centerHit,
  outerPt: outerPt, distToArms: distToArms, enterAdjust: enterAdjust, exitAdjust: exitAdjust };"""))

# ---------------------------------------------------------------- index.html
H = "index.html"
edits.append((H, """        <div class="row">
          <label>尾巴</label>
          <div class="sw" id="sw-pin" title="把螺线末端脱轨改成一段贝塞尔，末端落在钉上"><i></i><span class="lbl">关</span></div>
        </div>
        <div class="row">
          <label>钉</label>
          <div class="pills" id="seg-pinkind">
            <button data-v="rel" title="相对钉：钉跟着螺线走，没动螺线时几何一个数都不变">相对</button>
            <button data-v="abs" title="绝对钉：钉钉在文档坐标上，改圆心或大小会让形状按钉重解">绝对</button>
          </div>
        </div>
        <div class="pinbar" id="pin-bar" hidden>
          <button id="btn-pin">＋ 在预览上点一下</button>
          <span class="state" id="pin-state">未钉</span>
        </div>""", """        <div class="row" id="row-pinkind" hidden>
          <label>钉</label>
          <div class="pills" id="seg-pinkind">
            <button data-v="rel" title="相对钉：钉跟着螺线走，没动螺线时几何一个数都不变">相对</button>
            <button data-v="abs" title="绝对钉：钉钉在文档坐标上，改圆心或大小会让形状按钉重解">绝对</button>
          </div>
        </div>
        <div class="hint" id="pin-hint">双击画布召唤钉 · 调节态里双击任意处退出 · Delete 删钉</div>"""))

edits.append((H, """    <canvas id="cv"></canvas>""", """    <canvas id="cv"></canvas>
    <button class="fitbtn" id="btn-fit" title="视野自适应：把参考与螺线一起框进来">⤢</button>"""))

edits.append((H, """<script src="src/spiral-core.js?v=0.1.15"></script>
<script src="js/main.js?v=0.1.15"></script>""", """<script src="src/spiral-core.js?v=0.1.16"></script>
<script src="js/main.js?v=0.1.16"></script>"""))

# ---------------------------------------------------------------- main.css
C = "css/main.css"
edits.append((C, """#fatal{""", """.fitbtn{position:absolute;right:10px;top:10px;z-index:5;width:26px;height:26px;padding:0;
  line-height:24px;font-size:14px;border-radius:6px;background:rgba(43,43,43,.9);
  border:1px solid var(--line);color:var(--fg2)}
.fitbtn:hover{color:var(--fg);border-color:#5a5a5a}
#fatal{"""))

# ---------------------------------------------------------------- apply
try:
    for rel, old, new in edits:
        p = ROOT / rel
        raw = p.read_bytes()
        crlf = b"\r\n" in raw
        t = raw.decode("utf-8")
        if crlf: t = t.replace("\r\n", "\n")
        n = t.count(old)
        if n != 1:
            print("FAIL  %-14s hits=%d  <<%s>>" % (rel, n, old.splitlines()[0][:60]))
            sys.exit(1)
        t = t.replace(old, new, 1)
        if crlf: t = t.replace("\n", "\r\n")
        p.write_bytes(t.encode("utf-8"))
        print("ok    %-14s %d chars" % (rel, len(old)))
    print("ALL PATCHED", len(edits))
except Exception as e:
    print("ERROR", e); sys.exit(1)
