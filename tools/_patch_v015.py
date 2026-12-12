# -*- coding: utf-8 -*-
"""BetterSpiral 0.1.15 第一批改动：
   1) 参考层闭合段画成曲线（closePath 只拉直线）
   2) 视野 zoom/pan + fit（选区 ∪ 螺线 + 8%）
   3) 空格/中键平移、滚轮以光标为锚缩放、双击回 fit
   4) Esc 分焦点（输入框只还原数值）
   5) 撤「末端收在/中段经过」UI，改成一个开关「尾巴」
   6) 启动时清空旧预设（留痕到 %TEMP%\\betterspiral-err.log）
"""
import pathlib
import sys

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")


def patch(path, pairs):
    p = ROOT / path
    raw = p.read_bytes()
    crlf = b"\r\n" in raw
    t = raw.decode("utf-8").replace("\r\n", "\n")
    for old, new in pairs:
        n = t.count(old)
        if n != 1:
            print("!! %s 命中 %d 次，退出：\n%s" % (path, n, old[:160]))
            sys.exit(1)
        t = t.replace(old, new, 1)
    if crlf:
        t = t.replace("\n", "\r\n")
    p.write_bytes(t.encode("utf-8"))
    print("ok %-12s %d 处" % (path, len(pairs)))


# ------------------------------------------------------------------ index.html
HTML = [
    ("""        <div class="row">
          <label>模式</label>
          <div class="pills" id="seg-pinmode">
            <button data-v="none">无</button>
            <button data-v="end">末端收在</button>
            <button data-v="mid">中段经过</button>
            <button data-v="tag">末端脱轨</button>
          </div>
        </div>""",
     """        <div class="row">
          <label>尾巴</label>
          <div class="sw" id="sw-pin" title="把螺线末端脱轨改成一段贝塞尔，末端落在钉上"><i></i><span class="lbl">关</span></div>
        </div>"""),
]

# ------------------------------------------------------------------ main.js
MAIN = [
    # 1) 闭合段
    ("""      if (p.closed) ctx.closePath();
      ctx.stroke();""",
     """      if (p.closed) {
        // closePath() 只会拉直线：4 锚点的圆会变成「3/4 圆 + 一段弦」（2026-12-09 实测）。
        // 闭合段必须自己按贝塞尔画：末点出柄 + 首点入柄 + 首点。
        var aL = pts[pts.length - 1], bF = pts[0];
        var cc1 = d2s(aL[0] + (aL[4] || 0), aL[1] + (aL[5] || 0));
        var cc2 = d2s(bF[0] + (bF[2] || 0), bF[1] + (bF[3] || 0));
        var ee = d2s(bF[0], bF[1]);
        ctx.bezierCurveTo(cc1.x, cc1.y, cc2.x, cc2.y, ee.x, ee.y);
        ctx.closePath();
      }
      ctx.stroke();"""),

    # 2) view 增加 zoom/pan
    ("var view = { scale: 1, ox: 0, oy: 0, w: 0, h: 0 };",
     "var view = { scale: 1, ox: 0, oy: 0, w: 0, h: 0, zoom: 1, panX: 0, panY: 0 };\nvar spaceDown = false;"),

    # 3) layout 保留 zoom/pan
    ("  view = { scale: sc, ox: (w - abw * sc) / 2, oy: (h - abh * sc) / 2, w: w, h: h };",
     "  view.scale = sc;\n  view.ox = (w - abw * sc) / 2;\n  view.oy = (h - abh * sc) / 2;\n  view.w = w; view.h = h;"),

    # 4) d2s/s2d 套上 zoom/pan，并补 fit/zoomAt
    ("""function d2s(x, y) {
  var t = view.scale * (y - AB.top);
  var abhPx = (AB.bottom - AB.top) * view.scale;
  return { x: view.ox + (x - AB.left) * view.scale, y: YFLIP ? view.oy + abhPx - t : view.oy + t };
}
function s2d(x, y) {
  var abhPx = (AB.bottom - AB.top) * view.scale;
  var t = (YFLIP ? (view.oy + abhPx - y) : y - view.oy) / view.scale;
  return { x: AB.left + (x - view.ox) / view.scale, y: AB.top + t };
}""",
     """function zmap(bx, by) {
  var z = view.zoom || 1, cx = view.w / 2, cy = view.h / 2;
  return { x: cx + (bx - cx) * z + (view.panX || 0), y: cy + (by - cy) * z + (view.panY || 0) };
}
function unzmap(x, y) {
  var z = view.zoom || 1, cx = view.w / 2, cy = view.h / 2;
  return { x: cx + (x - (view.panX || 0) - cx) / z, y: cy + (y - (view.panY || 0) - cy) / z };
}
function d2s(x, y) {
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
  if (st.center) out.push({ x: st.center.x, y: st.center.y });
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
/** 视野自适应：参考 ∪ 螺线，四周留 8% */
function fitView() {
  var bb = bboxOf(refPtsForFit().concat(spiralPtsForFit()));
  if (!bb) { view.zoom = 1; view.panX = 0; view.panY = 0; draw(); return; }
  var keepZ = view.zoom, keepX = view.panX, keepY = view.panY;
  view.zoom = 1; view.panX = 0; view.panY = 0;
  var p0 = d2s(bb.l, bb.t), p1 = d2s(bb.r, bb.b);
  var w0 = Math.abs(p1.x - p0.x) || 1, h0 = Math.abs(p1.y - p0.y) || 1;
  var pad = 0.08;
  var z = Math.min(view.w * (1 - pad * 2) / w0, view.h * (1 - pad * 2) / h0);
  if (!isFinite(z) || z <= 0) { view.zoom = keepZ; view.panX = keepX; view.panY = keepY; draw(); return; }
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
  var t = view.scale * (d.y - AB.top);
  var abhPx = (AB.bottom - AB.top) * view.scale;
  var bx = view.ox + (d.x - AB.left) * view.scale;
  var by = YFLIP ? view.oy + abhPx - t : view.oy + t;
  view.zoom = z;
  view.panX = sx - (cx + (bx - cx) * z);
  view.panY = sy - (cy + (by - cy) * z);
  draw();
}"""),

    # 5) onDown：中键 / 空格平移 + 抢焦点
    ("""function onDown(e) {
  if (e.button !== 0) return;
  var r = $('cv').getBoundingClientRect();
  var d = s2d(e.clientX - r.left, e.clientY - r.top);""",
     """function onDown(e) {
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
  var d = s2d(e.clientX - r.left, e.clientY - r.top);"""),

    # 6) onMove：平移分支
    ("""  if (dragGrip) { applyGrip(d); return; }
  if (!drag) return;""",
     """  if (drag && drag.mode === 'pan') {
    view.panX = drag.px + (e.clientX - drag.sx);
    view.panY = drag.py + (e.clientY - drag.sy);
    draw(); return;
  }
  if (dragGrip) { applyGrip(d); return; }
  if (!drag) return;"""),

    # 7) onUp：平移结束
    ("""function onUp(e) {
  if (dragGrip) { dragGrip = null; st.grip = null; draw(); return; }""",
     """function onUp(e) {
  if (drag && drag.mode === 'pan') {
    drag = null; $('cv').style.cursor = spaceDown ? 'grab' : 'default'; return;
  }
  if (dragGrip) { dragGrip = null; st.grip = null; draw(); return; }"""),

    # 8) 画布上的滚轮与双击（替换旧的 Esc-only 监听）
    ("""  cv.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && st.pick) { st.pick = null; cv.style.cursor = 'default'; draw(); }
  });""",
     """  cv.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  cv.addEventListener('wheel', function (e) {
    e.preventDefault();
    var rc = cv.getBoundingClientRect();
    zoomAt(e.clientX - rc.left, e.clientY - rc.top, e.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });
  cv.addEventListener('dblclick', function () { fitView(); });"""),

    # 9) syncUI：不再有 seg-pinmode，改开关
    ("""  setPills($('seg-pinmode'), st.pinMode);
  setPills($('seg-pinkind'), st.pinKind);""",
     """  var swp = $('sw-pin');
  if (swp) {
    swp.classList.toggle('on', st.pinMode === 'tag');
    swp.querySelector('.lbl').textContent = st.pinMode === 'tag' ? '开' : '关';
  }
  setPills($('seg-pinkind'), st.pinKind);"""),

    # 10) bindUI：模式 pills → 尾巴开关
    ("""  $('seg-pinmode').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    st.pinMode = b.getAttribute('data-v');
    st.adjust = false;
    $('cv').style.cursor = 'default';
    if (st.pinMode === 'none') { st.pin = null; st.pinRel = null; st.pendingPin = null; }
    else if (st.pin && st.center && st.rEnd) st.pinRel = pinToRel(st.pin);  // 换模式：钉不动，只换描述
    syncUI(); draw();
  });""",
     """  $('sw-pin').addEventListener('click', function () {
    st.pinMode = (st.pinMode === 'tag') ? 'none' : 'tag';
    st.adjust = false;
    $('cv').style.cursor = 'default';
    if (st.pinMode === 'none') { st.pin = null; st.pinRel = null; st.pendingPin = null; }
    else if (st.pin && st.center && st.rEnd) st.pinRel = pinToRel(st.pin);
    syncUI(); draw();
  });"""),

    # 11) Esc 分焦点 + 空格
    ("""document.addEventListener('keydown', function (ev) {
  if (ev.key !== 'Escape') return;
  if (st.adjust) {""",
     """document.addEventListener('keydown', function (ev) {
  var kk = ev.key;
  if (kk === ' ' || kk === 'Spacebar') {
    if (!spaceDown) { spaceDown = true; if (!drag) $('cv').style.cursor = 'grab'; }
    if (((ev.target || {}).tagName) !== 'INPUT') ev.preventDefault();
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
  if (st.adjust) {"""),

    # 12) keyup 释放空格
    ("""// 演示/离线截图用：?demo&ref 造一个假的「参考选区」，让风格能在浏览器里看""",
     """document.addEventListener('keyup', function (ev) {
  var kk = ev.key;
  if (kk === ' ' || kk === 'Spacebar') {
    spaceDown = false;
    if (!drag) $('cv').style.cursor = 'default';
  }
});

// 演示/离线截图用：?demo&ref 造一个假的「参考选区」，让风格能在浏览器里看"""),

    # 13) 参考刷新后自动 fit
    ("""    st.ref = d; st.refOn = true; refInfo(); draw();
    toast('已读入 ' + d.sel + ' 个对象 · ' + d.paths + ' 条路径');""",
     """    st.ref = d; st.refOn = true; refInfo();
    fitView();
    toast('已读入 ' + d.sel + ' 个对象 · ' + d.paths + ' 条路径');"""),

    # 14) 启动时清空旧预设（一次性，留痕）
    ("""function loadPresets() {""",
     """function purgeOldPresets() {
  try {
    if (localStorage.getItem('bs.purge.v1')) return;
    var raw = localStorage.getItem(PKEY);
    if (raw) logErr('preset-purge ' + new Date().toISOString() + ' ' + raw);
    localStorage.removeItem(PKEY);
    localStorage.setItem('bs.purge.v1', new Date().toISOString().slice(0, 10));
    trace('presets:purged');
  } catch (e) {}
}
function loadPresets() {"""),
]

patch("index.html", HTML)
patch("js/main.js", MAIN)

# ?v= 升版本（三处）
p = ROOT / "index.html"
raw = p.read_bytes()
crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")
n = t.count("?v=0.1.14")
t = t.replace("?v=0.1.14", "?v=0.1.15")
if crlf:
    t = t.replace("\n", "\r\n")
p.write_bytes(t.encode("utf-8"))
print("ok index.html 版本号 %d 处 -> 0.1.15" % n)
