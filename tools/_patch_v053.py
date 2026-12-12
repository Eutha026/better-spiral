# -*- coding: utf-8 -*-
"""0.5.3：初始对称（共用 pin 对象）+ 长按 300ms 拆/装 + 单行滑动条 + 绝对钉拖 E 修好 + 最直判据"""
import io, sys

def rd(p):
    with io.open(p, 'r', encoding='utf-8', newline='') as f:
        return f.read().replace('\r\n', '\n')

def wr(p, s):
    with io.open(p, 'w', encoding='utf-8', newline='') as f:
        f.write(s.replace('\n', '\r\n'))

def sub(s, old, new, tag):
    c = s.count(old)
    if c != 1:
        print('MISS %s: hits=%d' % (tag, c)); sys.exit(1)
    print('ok   %s' % tag)
    return s.replace(old, new)

M = 'js/main.js'; H = 'index.html'; C = 'css/main.css'
m = rd(M); h = rd(H); c = rd(C)

# P1 blankPin 带 linked:true（新建的钉默认属于对称组）
m = sub(m, "  return { rel: null, pinAbs: null, cutFrac: 0.2,\n"
           "           c2Rel: { k: 1 / 3, ang: 0 }, c2Abs: null };",
           "  return { rel: null, pinAbs: null, cutFrac: 0.2, linked: true,\n"
           "           c2Rel: { k: 1 / 3, ang: 0 }, c2Abs: null };", 'P1 blankPin')

# P2 clonePin 带上 linked
m = sub(m, "           c2Abs: p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null };",
           "           c2Abs: p.c2Abs ? { x: p.c2Abs.x, y: p.c2Abs.y } : null,\n"
           "           linked: !!p.linked };", 'P2 clonePin')

# P3 新增臂共用同一个对象（= 对称）
m = sub(m, "  while (st.pins.length < n) st.pins.push(clonePin(st.pins[0]));",
           "  // 新增的臂共用同一个 pin 对象：初始态所有臂对称，长按某颗才拆出私有副本\n"
           "  while (st.pins.length < n) st.pins.push(st.pins[0]);", 'P3 ensurePins')

# P4 syncPin：cutFrac 与钉的性质无关，绝对钉下也要写回（0.5.2 拖不动 E 的真因）
m = sub(m, "  if (st.pinKind === 'rel') {\n"
           "    if (st.pinRel) p.rel = st.pinRel;\n"
           "    if (st.cutFrac != null) p.cutFrac = st.cutFrac;",
           "  // 脱钉点跟钉的性质无关：两种钉都要写回，否则绝对钉下拖 E 拖不动（0.5.2 bug）\n"
           "  if (st.cutFrac != null) p.cutFrac = st.cutFrac;\n"
           "  if (st.pinKind === 'rel') {\n"
           "    if (st.pinRel) p.rel = st.pinRel;", 'P4 syncPin')

# P5 新函数块
BLOCK = """/* ---------------- 0.5.3 多钉：初始对称 + 长按拆开 + 单行滑动条 ---------------- */
var HOLD_MS = 300;
var holdTimer = null, holdPress = null;

/** 这颗钉是否还在对称组里（共用同一个对象） */
function pinLinked(k) {
  var p = st.pins && st.pins[k];
  return !!(p && p.linked);
}
/** 长按 = 拆开这颗钉（复制私有副本）/ 再长按 = 装回对称组 */
function togglePinLink(k) {
  ensurePins();
  var n = Math.max(1, Math.round(st.arms || 1));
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
function clearHold() { clearHoldTimer(); holdPress = null; }
function startHold() {
  clearHoldTimer();
  holdTimer = setTimeout(function () {
    holdTimer = null;
    if (!holdPress) return;
    var k = holdPress.k;
    holdPress = null;
    dragGrip = null; st.grip = null;
    togglePinLink(k);
  }, HOLD_MS);
}
var PIN_CN = ['\\u2460', '\\u2461', '\\u2462', '\\u2463', '\\u2464', '\\u2465', '\\u2466', '\\u2467'];
/** 臂的单行滑动条：点它切臂，长按画布上的钉拆开 */
function refreshPinList() {
  var box = $('pin-list'), row = $('row-pinlist');
  if (!box || !row) return;
  var n = Math.max(1, Math.round(st.arms || 1));
  var show = st.pinMode === 'tag' && !!st.pin && n > 1;
  row.hidden = !show;
  if (!show) return;
  var sig = n + '|' + st.pinIdx, k;
  for (k = 0; k < n; k++) sig += (pinLinked(k) ? 'L' : 'I');
  if (box.getAttribute('data-sig') === sig) return;
  box.setAttribute('data-sig', sig);
  box.innerHTML = '';
  for (var j = 0; j < n; j++) {
    var b = document.createElement('button');
    b.className = 'pchip' + (j === st.pinIdx ? ' on' : '') + (pinLinked(j) ? '' : ' solo');
    b.setAttribute('data-k', j);
    b.title = pinLinked(j)
      ? ('\\u7b2c ' + (j + 1) + ' \\u9897 · 点它切过去；长按画布上的钉可拆开')
      : ('\\u7b2c ' + (j + 1) + ' \\u9897 · 已拆开，只动它自己；长按装回');
    b.innerHTML = '<i style="background:' + PINCOL[j % PINCOL.length] + '"></i>' +
                  (PIN_CN[j] || (j + 1)) + '<span>' + (pinLinked(j) ? '\\u5bf9\\u79f0' : '\\u72ec\\u7acb') + '</span>';
    box.appendChild(b);
  }
}

function paintPin(o) {
  refreshPinList();"""
m = sub(m, "function paintPin(o) {", BLOCK, 'P5 block+paintPin')

# P6 onDown：按住钉先不动手，位移超 3px 才算拖
m = sub(m, "    st.grip = g;\n    st.lastSnap = null;\n    dragGrip = { g: g };\n    applyGrip(d);\n    return;",
           "    st.grip = g;\n    st.lastSnap = null;\n    dragGrip = { g: g };\n"
           "    if (g === 'p') {\n"
           "      // 按住钉不动 300ms = 拆开/装回这颗钉；动起来才算拖\n"
           "      holdPress = { k: st.pinIdx, x: d.x, y: d.y };\n"
           "      startHold();\n"
           "    } else {\n"
           "      applyGrip(d);\n"
           "    }\n    return;", 'P6 onDown')

# P7 onMove：长按阈值内不拖
m = sub(m, "  if (dragGrip) { st.ctrlNow = !!(e.ctrlKey || e.metaKey); applyGrip(d); return; }",
           "  if (dragGrip) {\n"
           "    if (holdPress) {\n"
           "      if (Math.hypot(d.x - holdPress.x, d.y - holdPress.y) * view.scale * view.zoom > 3) clearHold();\n"
           "      else return;\n"
           "    }\n"
           "    st.ctrlNow = !!(e.ctrlKey || e.metaKey); applyGrip(d); return;\n  }", 'P7 onMove')

# P8 onUp 清长按
m = sub(m, "function onUp(e) {\n", "function onUp(e) {\n  clearHold();\n", 'P8 onUp')

# P9 最直：达标解里取最小转向
m = sub(m, "    if (!best && turn <= CUT_TURN_MAX) best = { cf: cf, turn: turn };",
           "    // 0.5.3：达标解里取「最直」（转向最小），不再取「切得最少」\n"
           "    if (turn <= CUT_TURN_MAX && (!best || turn < best.turn)) best = { cf: cf, turn: turn };",
           'P9 cutScan')

# P10 bindUI：滑动条点击
m = sub(m, "  $('btn-fit').addEventListener('click', function () { fitView(); draw(); });",
           "  $('pin-list').addEventListener('click', function (e) {\n"
           "    var b = e.target.closest('.pchip'); if (!b) return;\n"
           "    var k = parseInt(b.getAttribute('data-k'), 10);\n"
           "    if (!(k >= 0)) return;\n"
           "    if (k !== st.pinIdx) switchPinIdx(k);\n"
           "    if (!st.adjust) enterAdjust();\n"
           "    draw();\n"
           "  });\n"
           "  $('btn-fit').addEventListener('click', function () { fitView(); draw(); });", 'P10 bindUI')

# P11 curParams 存对称标记
m = sub(m, "                 c2: { k: num(q.c2Rel ? q.c2Rel.k : 1 / 3, 4),\n"
           "                       angDeg: num((q.c2Rel ? q.c2Rel.ang : 0) * R2D, 2) } };",
           "                 c2: { k: num(q.c2Rel ? q.c2Rel.k : 1 / 3, 4),\n"
           "                       angDeg: num((q.c2Rel ? q.c2Rel.ang : 0) * R2D, 2) },\n"
           "                 L: q.linked ? 1 : 0 };", 'P11 curParams')

# P12 loadPreset 还原对称组（只认显式 L=1，旧预设保持独立）
m = sub(m, "      // 视图字段对齐臂 0（预设里的 pin 是臂 0，但当前臂可能不是，不对齐就会把臂 0 写坏）",
           "      // 0.5.3 对称：显式标了 L=1 的臂共用同一个对象；旧预设没有 L，保持各自独立\n"
           "      var masterP = null;\n"
           "      for (var mi = 0; mi < st.pins.length; mi++) {\n"
           "        if (p.pins[mi] && p.pins[mi].L) {\n"
           "          if (!masterP) { masterP = st.pins[mi]; masterP.linked = true; }\n"
           "          else { st.pins[mi] = masterP; }\n"
           "        } else { st.pins[mi].linked = false; }\n"
           "      }\n"
           "      // 视图字段对齐臂 0（预设里的 pin 是臂 0，但当前臂可能不是，不对齐就会把臂 0 写坏）",
           'P12 loadPreset')

# P13 __bs 导出
m = sub(m, "  setPinKind: setPinKind, d2s: d2s, s2d: s2d, centerHit: centerHit,",
           "  setPinKind: setPinKind, d2s: d2s, s2d: s2d, centerHit: centerHit,\n"
           "  pinLinked: pinLinked, togglePinLink: togglePinLink, refreshPinList: refreshPinList,\n"
           "  switchPinIdx: switchPinIdx, enterAdjust: enterAdjust,", 'P13 __bs')

# P14 版本号
m = sub(m, "var VER = '0.5.2';", "var VER = '0.5.3';", 'P14 VER')
if h.count('?v=0.5.2') != 3: print('MISS P15 ?v=0.5.2 hits=%d' % h.count('?v=0.5.2')); sys.exit(1)
h = h.replace('?v=0.5.2', '?v=0.5.3'); print('ok   P15 ?v x3')

# P16 HTML 臂滑动条
h = sub(h, '        <div class="hint" id="pin-hint">',
           '        <div class="row" id="row-pinlist" hidden>\n'
           '          <label>\u81c2</label>\n'
           '          <div class="pinlist" id="pin-list"></div>\n'
           '        </div>\n'
           '        <div class="hint" id="pin-hint">', 'P16 html row')

# P17 CSS
c = c.rstrip('\n') + """
/* 0.5.3 多钉：单行横滑，8 颗以内不用滚 */
#row-pinlist{align-items:center}
.pinlist{display:flex;gap:4px;overflow-x:auto;flex:1 1 auto;padding:1px 0;scrollbar-width:thin}
.pchip{display:inline-flex;align-items:center;gap:4px;flex:0 0 auto;height:22px;padding:0 7px;
  font-size:12px;border-radius:11px;background:#2b2b2b;border:1px solid #3d3d3d;color:#9a9a9a;cursor:pointer}
.pchip i{width:7px;height:7px;border-radius:50%;display:block}
.pchip span{font-size:11px;opacity:.75}
.pchip.on{background:#2d5fa8;border-color:#3f7bd0;color:#fff}
.pchip.on span{opacity:.9}
.pchip.solo{border-style:dashed}
"""
print('ok   P17 css')

wr(M, m); wr(H, h); wr(C, c)
print('DONE  main=%d html=%d css=%d' % (len(m), len(h), len(c)))
