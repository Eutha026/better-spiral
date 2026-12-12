# -*- coding: utf-8 -*-
"""钉的两种性质（相对/绝对）+ 新手势。逐条替换，命中数必须为 1。"""
import sys, pathlib

JS = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
HTML = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\index.html")

def load(p):
    raw = p.read_bytes()
    crlf = b"\r\n" in raw
    t = raw.decode("utf-8").replace("\r\n", "\n")
    return t, crlf

def save(p, t, crlf):
    if crlf:
        t = t.replace("\n", "\r\n")
    p.write_bytes(t.encode("utf-8"))

def sub(t, old, new, tag):
    n = t.count(old)
    if n != 1:
        print("FAIL %s: hits=%d" % (tag, n))
        sys.exit(1)
    t = t.replace(old, new, 1)
    print("ok   %s" % tag)
    return t

js, js_crlf = load(JS)
html, html_crlf = load(HTML)

# ---------------------------------------------------------------- 1 状态
js = sub(js,
"  pinMode: 'none', pin: null, cutFrac: 0.2,",
"  pinMode: 'none', pin: null, pinKind: 'rel', pinRel: null, cutFrac: 0.2,",
"state")

# ---------------------------------------------------------------- 2 钉的性质：一组纯函数
HELPERS = r'''// ------------------------------------------------------------------ 钉的两种性质
/* 相对钉（默认）：形状参数是主数据，钉只是投影 —— 只要没改螺线，几何一个数都不变。
   绝对钉：钉的坐标是主数据，相对量每次现算 —— 改圆心或大小都会让形状按钉重解。
   切换只做一次表示转换：不在切换的瞬间重解，也不让曲线位移。 */
var PINKEY = 'bs.pinkind.v1';
function loadPinKind() {
  try {
    var v = localStorage.getItem(PINKEY);
    if (v === 'rel' || v === 'abs') st.pinKind = v;
  } catch (e) {}
}
function savePinKind() { try { localStorage.setItem(PINKEY, st.pinKind); } catch (e) {} }
function tipPoint() {
  return { x: st.center.x + st.rEnd * Math.cos(st.thetaV),
           y: st.center.y + st.rEnd * Math.sin(st.thetaV) };
}
/** 相对量 → 文档坐标。tag 的钉允许甩到外端之外，mid 必须落在内侧 */
function pinFromRel(pr) {
  if (!pr || !st.center || !st.rEnd) return null;
  if (st.pinMode === 'end') return tipPoint();
  var a = st.pinMode === 'tag'
    ? st.thetaV + (pr.angDeg || 0) * D2R
    : st.thetaV + (pr.backDeg || 0) * D2R * (st.ccw ? 1 : -1);
  var hi = st.pinMode === 'tag' ? 3 : 0.985;
  var r = clamp(pr.rRatio, 0.02, hi) * st.rEnd;
  return { x: st.center.x + r * Math.cos(a), y: st.center.y + r * Math.sin(a) };
}
/** 文档坐标 → 相对量（只在切换性质、换钉模式、落钉时用一次） */
function pinToRel(P) {
  if (!P || !st.center || !st.rEnd) return null;
  if (st.pinMode === 'end') return { rRatio: 1, backDeg: 0 };
  var dx = P.x - st.center.x, dy = P.y - st.center.y, d = Math.hypot(dx, dy);
  if (d < 1e-9) return null;
  var a = Math.atan2(dy, dx);
  if (st.pinMode === 'tag') {
    return { rRatio: clamp(d / st.rEnd, 0.02, 3),
             angDeg: ((a - st.thetaV) * R2D + 540) % 360 - 180 };
  }
  var back = st.ccw ? S.norm2pi(a - st.thetaV) : S.norm2pi(st.thetaV - a);
  return { rRatio: clamp(d / st.rEnd, 0.02, 0.985), backDeg: back * R2D };
}
/** 相对钉：每次绘制前从参数重建 st.pin，保证「没改螺线 ⇒ 几何不变」 */
function syncPin() {
  if (st.pinKind !== 'rel' || st.pinMode === 'none') return;
  var P = pinFromRel(st.pinRel);
  if (P) st.pin = P;
}
/** 用户落钉：先落坐标，相对钉再顺手记下相对量 */
function setPinAt(P) {
  if (!P) return;
  st.pendingPin = null;
  if (st.pinKind === 'rel') {
    if (st.pinMode === 'end') {
      // 末端收在：钉就是外端，改钉等于改半径与朝向
      var dx = P.x - st.center.x, dy = P.y - st.center.y, d = Math.hypot(dx, dy);
      if (d >= 0.5) { st.rEnd = d; st.thetaV = Math.atan2(dy, dx); }
      st.pin = { x: P.x, y: P.y };
      return;
    }
    var q = pinToRel(P);
    if (q) st.pinRel = q;
  }
  st.pin = { x: P.x, y: P.y };
}
function setPinKind(k) {
  if (k === st.pinKind) return;
  if (k === 'abs') {
    syncPin();                       // 把当前投影冻成坐标
    st.pinKind = 'abs';
  } else {
    var P = st.pin;                  // 此刻仍是绝对坐标主数据
    st.pinKind = 'rel';
    if (P) st.pinRel = pinToRel(P);
    syncPin();
  }
  savePinKind(); syncUI(); draw();
}

'''
js = sub(js,
"// ------------------------------------------------------------------ 参数 → 选项\n",
HELPERS + "// ------------------------------------------------------------------ 参数 → 选项\n",
"helpers")

# ---------------------------------------------------------------- 3 末端收在：相对钉时不反解
js = sub(js,
"""function endFromPin() {
  if (st.pinMode !== 'end' || !st.pin || !st.center) return null;""",
"""function endFromPin() {
  // 相对钉时半径与朝向是主数据，钉只是外端的投影，不能再反过来定几何
  if (st.pinMode !== 'end' || st.pinKind !== 'abs' || !st.pin || !st.center) return null;""",
"endFromPin")

# ---------------------------------------------------------------- 4 绘制前同步
js = sub(js,
"""  var o = makeOpt();
  TMP.opt = o;""",
"""  syncPin();
  var o = makeOpt();
  TMP.opt = o;""",
"draw syncPin")

# ---------------------------------------------------------------- 5 抓手落钉
js = sub(js,
"  if (st.grip === 'p' || !g) { st.pin = { x: d.x, y: d.y }; }",
"  if (st.grip === 'p' || !g) { setPinAt(d); }",
"applyGrip p")

# ---------------------------------------------------------------- 6 手势状态机
OLD_MOVE = """function onDown(e) {
  if (e.button !== 0) return;
  var r = $('cv').getBoundingClientRect();
  var d = s2d(e.clientX - r.left, e.clientY - r.top);

  // 调节态：一切点击都归钉；先判断抓到了哪个抓手
  if (st.adjust && st.pinMode !== 'none') {
    var g = st.pinMode === 'tag' ? hitTagGrip(d, r) : null;
    if (!g) { st.pin = d; g = 'p'; }
    st.grip = g;
    dragGrip = { g: g };
    applyGrip(d);
    return;
  }

  if (st.pick === 'pin') {
    st.pin = d; st.pick = null;
    $('cv').style.cursor = 'default';
    draw(); return;
  }
  drag = { x: d.x, y: d.y, moved: false };
}
function onMove(e) {
  if (dragGrip) {
    var rr = $('cv').getBoundingClientRect();
    applyGrip(s2d(e.clientX - rr.left, e.clientY - rr.top));
    return;
  }
  if (!drag) return;
  var r = $('cv').getBoundingClientRect();
  var d = s2d(e.clientX - r.left, e.clientY - r.top);
  if (!drag.moved && Math.hypot(d.x - drag.x, d.y - drag.y) * view.scale > 3) drag.moved = true;
  if (!drag.moved) return;
  if (!st.center) { st.center = { x: drag.x, y: drag.y }; }
  var dx = d.x - st.center.x, dy = d.y - st.center.y;
  var dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  st.rEnd = dist; st.thetaV = Math.atan2(dy, dx);
  if (st.pinMode === 'end') st.pin = { x: d.x, y: d.y };
  materializePin();
  draw();
}"""

NEW_MOVE = """function centerHit(d) {
  if (!st.center) return false;
  return Math.hypot(d.x - st.center.x, d.y - st.center.y) * (view.scale || 1) <= 11;
}
function onDown(e) {
  if (e.button !== 0) return;
  var r = $('cv').getBoundingClientRect();
  var d = s2d(e.clientX - r.left, e.clientY - r.top);

  // 调节态：一切点击都归钉；先判断抓到了哪个抓手
  if (st.adjust && st.pinMode !== 'none') {
    var g = st.pinMode === 'tag' ? hitTagGrip(d) : null;
    if (!g) { setPinAt(d); g = 'p'; }
    st.grip = g;
    dragGrip = { g: g };
    applyGrip(d);
    return;
  }

  if (st.pick === 'pin') {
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
  drag = { mode: 'size', had: has, x: d.x, y: d.y, moved: false };
}
function onMove(e) {
  var r = $('cv').getBoundingClientRect();
  var d = s2d(e.clientX - r.left, e.clientY - r.top);
  if (dragGrip) { applyGrip(d); return; }
  if (!drag) return;

  if (!drag.moved && Math.hypot(d.x - drag.x, d.y - drag.y) * view.scale > 3) drag.moved = true;
  if (!drag.moved) return;

  if (drag.mode === 'move') {
    st.center = { x: drag.c0.x + (d.x - drag.x), y: drag.c0.y + (d.y - drag.y) };
    draw(); return;
  }

  if (!st.center) { st.center = { x: drag.x, y: drag.y }; }
  var dx = d.x - st.center.x, dy = d.y - st.center.y;
  var dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  st.rEnd = dist; st.thetaV = Math.atan2(dy, dx);
  // 绝对钉 + 末端收在：钉就是外端，拖大小等于拖钉（唯一的退化格，两种写法等价）
  if (st.pinMode === 'end' && st.pinKind === 'abs') st.pin = { x: d.x, y: d.y };
  materializePin();
  draw();
}"""
js = sub(js, OLD_MOVE, NEW_MOVE, "onDown/onMove")

# ---------------------------------------------------------------- 7 预设置的钉落位
js = sub(js,
"""function materializePin() {
  if (!st.pendingPin || !st.center || !st.rEnd) return;
  var q = st.pendingPin;
  var a = q.mode === 'tag'
    ? st.thetaV + (q.angDeg || 0) * D2R
    : st.thetaV + q.backDeg * D2R * (st.ccw ? 1 : -1);
  st.pin = {
    x: st.center.x + q.rRatio * st.rEnd * Math.cos(a),
    y: st.center.y + q.rRatio * st.rEnd * Math.sin(a)
  };
  st.pendingPin = null;
}""",
"""function materializePin() {
  if (!st.pendingPin || !st.center || !st.rEnd) return;
  st.pinRel = { rRatio: st.pendingPin.rRatio, backDeg: st.pendingPin.backDeg,
                angDeg: st.pendingPin.angDeg };
  st.pendingPin = null;
  var P = pinFromRel(st.pinRel);
  if (P) st.pin = P;
}""",
"materializePin")

# ---------------------------------------------------------------- 8 onUp
js = sub(js,
"""function onUp(e) {
  if (dragGrip) { dragGrip = null; st.grip = null; draw(); return; }
  if (!drag) return;
  var r = $('cv').getBoundingClientRect();
  if (!drag.moved) {
    var d = s2d(e.clientX - r.left, e.clientY - r.top);
    st.center = d;
    if (st.pinMode === 'end') st.pin = null;
  }
  drag = null;
  draw();
}""",
"""function onUp(e) {
  if (dragGrip) { dragGrip = null; st.grip = null; draw(); return; }
  if (!drag) return;
  var r = $('cv').getBoundingClientRect();
  if (!drag.moved && !drag.had) {
    // 还没有螺线：单击只定圆心，半径留给接下来那次拖动
    st.center = s2d(e.clientX - r.left, e.clientY - r.top);
    st.rEnd = null; st.thetaV = null;
  }
  // 已有螺线时单击空白：忽略，不重开也不清空（要重来按 Esc）
  drag = null;
  $('cv').style.cursor = st.adjust ? 'crosshair' : 'default';
  draw();
}""",
"onUp")

# ---------------------------------------------------------------- 9 状态行 + 钉的两种画法
js = sub(js,
"""  stateEl.textContent = st.adjust
    ? (st.pinMode === 'tag' ? '调节中 · 点/拖画布改切点与手柄' : '调节中 · 点画布改钉')
    : (st.pin ? ('已钉 · 跟随 ' + st.arms + ' 条臂') : '未钉');""",
"""  var kindTxt = st.pinKind === 'rel' ? '相对' : '绝对';
  stateEl.textContent = st.adjust
    ? (st.pinMode === 'tag' ? '调节中 · 点/拖画布改切点与手柄' : '调节中 · 点画布改钉')
    : (st.pin ? ('已钉（' + kindTxt + '）· 跟随 ' + st.arms + ' 条臂') : '未钉');""",
"pin state")

js = sub(js,
"""    var main = (k === 0);
    cross(ctx, q.x, q.y, main ? 7 : 5, main ? '#7ee787' : '#4f8a58');
    ctx.strokeStyle = main ? '#7ee787' : '#4f8a58'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(q.x, q.y, main ? 4.5 : 3, 0, TAU); ctx.stroke();""",
"""    var main = (k === 0);
    ctx.strokeStyle = main ? '#7ee787' : '#4f8a58';
    ctx.lineWidth = main ? 1.6 : 1.2;
    if (st.pinKind === 'rel') {
      // 相对钉：实心菱形，跟着螺线走
      var rr = main ? 5.5 : 4.2;
      ctx.fillStyle = main ? '#7ee787' : '#4f8a58';
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - rr); ctx.lineTo(q.x + rr, q.y);
      ctx.lineTo(q.x, q.y + rr); ctx.lineTo(q.x - rr, q.y);
      ctx.closePath(); ctx.fill();
    } else {
      // 绝对钉：空心钉头 + 十字，钉在文档坐标上
      cross(ctx, q.x, q.y, main ? 7 : 5, main ? '#7ee787' : '#4f8a58');
      ctx.beginPath(); ctx.arc(q.x, q.y, main ? 4.5 : 3, 0, TAU); ctx.stroke();
    }""",
"pin marker")

# ---------------------------------------------------------------- 10 syncUI / bindUI
js = sub(js,
"  setPills($('seg-pinmode'), st.pinMode);",
"  setPills($('seg-pinmode'), st.pinMode);\n  setPills($('seg-pinkind'), st.pinKind);",
"syncUI pills")

js = sub(js,
"""    st.pinMode = b.getAttribute('data-v');
    st.adjust = false;
    $('cv').style.cursor = 'default';
    if (st.pinMode === 'none') st.pin = null;
    syncUI(); draw();
  });""",
"""    st.pinMode = b.getAttribute('data-v');
    st.adjust = false;
    $('cv').style.cursor = 'default';
    if (st.pinMode === 'none') { st.pin = null; st.pinRel = null; st.pendingPin = null; }
    else if (st.pin && st.center && st.rEnd) st.pinRel = pinToRel(st.pin);  // 换模式：钉不动，只换描述
    syncUI(); draw();
  });
  $('seg-pinkind').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    setPinKind(b.getAttribute('data-v'));
  });""",
"bindUI pinkind")

# ---------------------------------------------------------------- 11 载入预设
js = sub(js,
"""    // 预设里的钉是相对量（rRatio × 拖拽半径；mid 用 backDeg，tag 用 angDeg）：有了圆心和尺寸就直接落位
    if (!st.center || !st.rEnd) {
      st.pendingPin = { mode: p.pin.mode, rRatio: p.pin.rRatio, backDeg: p.pin.backDeg, angDeg: p.pin.angDeg };
    } else {
      var back = p.pin.mode === 'tag' ? (p.pin.angDeg || 0) * D2R : p.pin.backDeg * D2R * (st.ccw ? 1 : -1);
      var a = st.thetaV + back;
      st.pin = {
        x: st.center.x + p.pin.rRatio * st.rEnd * Math.cos(a),
        y: st.center.y + p.pin.rRatio * st.rEnd * Math.sin(a)
      };
    }""",
"""    // 预设只存相对量：载入后不管哪种钉，都按相对量落位
    st.pinRel = { rRatio: p.pin.rRatio, backDeg: p.pin.backDeg, angDeg: p.pin.angDeg };
    if (!st.center || !st.rEnd) { st.pendingPin = st.pinRel; st.pin = null; }
    else { st.pendingPin = null; var P0 = pinFromRel(st.pinRel); if (P0) st.pin = P0; }""",
"loadPreset")

# ---------------------------------------------------------------- 12 seedDemo
js = sub(js,
"""    st.pin = { x: st.center.x + 1.02 * st.rEnd * Math.cos(a2), y: st.center.y + 1.02 * st.rEnd * Math.sin(a2) };
  }
}""",
"""    st.pin = { x: st.center.x + 1.02 * st.rEnd * Math.cos(a2), y: st.center.y + 1.02 * st.rEnd * Math.sin(a2) };
  }
  if (st.pinMode !== 'none' && st.pin) st.pinRel = pinToRel(st.pin);
}""",
"seedDemo")

# ---------------------------------------------------------------- 13 启动
js = sub(js,
"bindUI(); trace('ui:bound');",
"loadPinKind();\nbindUI(); trace('ui:bound');",
"boot loadPinKind")

js = sub(js,
"  $('applyChk').textContent = 'JS 0.1.11 已加载 · Ctrl+Enter 应用 · Ctrl+R 刷新选区';",
"  $('applyChk').textContent = 'JS 0.1.14 已加载 · Ctrl+Enter 应用 · Ctrl+R 刷新选区';",
"version mark")

# ---------------------------------------------------------------- 14 index.html：钉的性质行 + 版本参数
html = sub(html,
'        <div class="pinbar" id="pin-bar" hidden>',
'''        <div class="row">
          <label>钉</label>
          <div class="pills" id="seg-pinkind">
            <button data-v="rel" title="相对钉：钉跟着螺线走，没动螺线时几何一个数都不变">相对</button>
            <button data-v="abs" title="绝对钉：钉钉在文档坐标上，改圆心或大小会让形状按钉重解">绝对</button>
          </div>
        </div>
        <div class="pinbar" id="pin-bar" hidden>''',
"html pills")

assert html.count("0.1.13") >= 3, html.count("0.1.13")
html = html.replace("0.1.13", "0.1.14")
print("ok   index.html version 0.1.14")

save(JS, js, js_crlf)
save(HTML, html, html_crlf)
print("WROTE", JS.name, HTML.name)
