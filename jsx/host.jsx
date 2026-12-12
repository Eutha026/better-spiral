/*!
 * 更好的螺旋 · 宿主脚本（ExtendScript / Illustrator）
 * 面板算好绝对坐标的贝塞尔链，这里只负责落笔——不做任何几何计算。
 * 约定：payload 里的坐标就是文档坐标（与 artboardRect 同一套），原样写入。
 */
#target illustrator

var BS = (function () {
  'use strict';

  function q(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }
  function J(o) {
    if (o === null || o === undefined) return 'null';
    var t = typeof o, i, a;
    if (t === 'number') return isFinite(o) ? String(o) : 'null';
    if (t === 'boolean') return o ? 'true' : 'false';
    if (t === 'string') return q(o);
    if (o instanceof Array) {
      a = [];
      for (i = 0; i < o.length; i++) a.push(J(o[i]));
      return '[' + a.join(',') + ']';
    }
    a = [];
    for (var k in o) if (o.hasOwnProperty(k)) a.push(q(k) + ':' + J(o[k]));
    return '{' + a.join(',') + '}';
  }

  function activeDoc() {
    try {
      if (!app.documents.length) return null;
      return app.activeDocument;
    } catch (e) { return null; }
  }

  /** 文档与画板信息（面板用来自建预览视口） */
  function docInfo() {
    var doc = activeDoc();
    if (!doc) return J({ ok: false, msg: 'no-doc' });
    try {
      var idx = doc.artboards.getActiveArtboardIndex();
      var r = doc.artboards[idx].artboardRect;      // [left, top, right, bottom]
      return J({
        ok: true,
        ab: [r[0], r[1], r[2], r[3]],
        docName: doc.name,
        abName: doc.artboards[idx].name,
        abCount: doc.artboards.length,
        layer: doc.activeLayer ? doc.activeLayer.name : '',
        yDown: (r[1] < r[3])                        // 供诊断，不作为计算依据
      });
    } catch (e) {
      return J({ ok: false, msg: 'doc-info: ' + e.message });
    }
  }

  function famName(m) {
    var f = m.family === 'log' ? '对数' : (m.family === 'fermat' ? '费马' : '阿基米德');
    return f + ' ' + m.turns + '圈 ' + m.arms + '臂';
  }

  /**
   * payload = { center:{x,y}, arms:[[[x,y,inX,inY,outX,outY],...],...], meta:{...} }
   */
  function apply(json) {
    var doc = activeDoc();
    if (!doc) return J({ ok: false, msg: '没有打开的文档' });
    var data;
    try { data = eval('(' + json + ')'); } catch (e) { return J({ ok: false, msg: 'payload 解析失败' }); }
    if (!data || !data.arms || !data.arms.length) return J({ ok: false, msg: '空几何' });

    var layer = doc.activeLayer;
    if (!layer) return J({ ok: false, msg: '当前没有可用图层' });
    if (layer.locked) return J({ ok: false, msg: '当前图层被锁定' });

    var prevSel = doc.selection ? doc.selection : null;
    var made = [], g = null, i, j;
    try {
      g = layer.groupItems.add();
      g.name = '螺旋 · ' + famName(data.meta || {});

      for (i = 0; i < data.arms.length; i++) {
        var arm = data.arms[i];
        if (!arm || arm.length < 2) continue;
        var p = layer.pathItems.add();
        var pts = [];
        for (j = 0; j < arm.length; j++) pts.push([arm[j][0], arm[j][1]]);
        p.setEntirePath(pts);
        p.closed = false;
        p.filled = false;
        p.stroked = true;
        if (typeof p.strokeWidth === 'number' && (p.strokeWidth === 0 || p.strokeWidth === 1)) {
          // 保持文档默认描边宽度；0 会让它看不见
          if (p.strokeWidth === 0) p.strokeWidth = 1;
        }
        var pp = p.pathPoints;
        for (j = 0; j < pp.length && j < arm.length; j++) {
          var it = arm[j];
          pp[j].anchor = [it[0], it[1]];
          pp[j].leftDirection = [it[0] + it[2], it[1] + it[3]];
          pp[j].rightDirection = [it[0] + it[4], it[1] + it[5]];
        }
        try {
          if (!p.strokeColor || p.strokeColor.typename === 'NoColor') {
            var c = new RGBColor(); c.red = 0; c.green = 0; c.blue = 0;
            p.strokeColor = c;
          }
        } catch (e2) { /* 色彩模式怪异时不强设 */ }
        p.move(g, ElementPlacement.INSIDE);
        made.push(p);
      }

      if (!made.length) {
        g.remove();
        return J({ ok: false, msg: '没有生成任何路径' });
      }
      doc.selection = null;
      g.selected = true;
      app.redraw();
      var gb = null;
      try { gb = g.geometricBounds; } catch (e4) {}
      return J({ ok: true, name: g.name, paths: made.length, bounds: gb, layer: layer.name });
    } catch (e) {
      try { if (g && made.length === 0) g.remove(); } catch (e3) {}
      return J({ ok: false, msg: e.message + ' (line ' + e.line + ')' });
    }
  }

  /** 自检：面板可用性 + 坐标系方向 + 制图能力 */
  function probe() {
    var doc = activeDoc();
    var out = { ok: true, hasDoc: !!doc, items: [] };
    out.items.push('app.mousePosition=' + (typeof app.mousePosition));
    out.items.push('views=' + (doc ? doc.views.length : 'n/a'));
    if (doc) {
      var r = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;
      out.ab = [r[0], r[1], r[2], r[3]];
      out.yDown = (r[1] < r[3]);
      try {
        var v = doc.views[0];
        out.viewBounds = v.bounds ? [v.bounds[0], v.bounds[1], v.bounds[2], v.bounds[3]] : null;
        out.zoom = v.zoom;
        out.center = v.centerPoint ? [v.centerPoint[0], v.centerPoint[1]] : null;
      } catch (e) { out.items.push('view: ' + e.message); }
      // 落笔能力：画一条两锚点曲线再删掉
      try {
        var p = doc.activeLayer.pathItems.add();
        p.setEntirePath([[0, 0], [10, 10]]);
        p.pathPoints[0].rightDirection = [5, 0];
        var okCurve = (typeof p.pathPoints[0].rightDirection[0] === 'number');
        p.remove();
        out.curve = okCurve;
        out.items.push('bezier-handles=' + okCurve);
      } catch (e2) { out.items.push('curve: ' + e2.message); }
    }
    return J(out);
  }

  // ---- 参考选区：把选中对象读成「锚点 + 骨架」，坐标一律换算到文档坐标系 ----
  // 组里的路径，点坐标是组内局部坐标；复制到顶层再读，就能拿到文档坐标，读完立刻删掉副本。
  function docPathRec(p) {
    var pts = [], closed = false, tmp = null, src = p;
    try {
      var inDoc = true;
      try { inDoc = (p.parent && p.parent.typename === 'Document'); } catch (eP) { inDoc = false; }
      if (!inDoc) {
        tmp = p.duplicate(app.activeDocument, ElementPlacement.PLACEATEND);
        src = tmp;
      }
      closed = !!src.closed;
      var n = src.pathPoints.length;
      for (var i = 0; i < n; i++) {
        var q = src.pathPoints[i];
        // 手柄一律存「相对锚点的增量」，与 spiral-core 的 inX/outX 同一约定；
        // drawRef 会把它加回锚点再变换。存绝对坐标会被当增量再加一次 → 曲线炸成针形（2026-12-08 实测）。
        pts.push([q.anchor[0], q.anchor[1],
          q.leftDirection[0] - q.anchor[0], q.leftDirection[1] - q.anchor[1],
          q.rightDirection[0] - q.anchor[0], q.rightDirection[1] - q.anchor[1]]);
      }
    } catch (e) {
    } finally {
      if (tmp) { try { tmp.remove(); } catch (e2) {} }
    }
    return { pts: pts, closed: closed };
  }

  function collectPaths(item, out, depth) {
    if (depth > 4) return;
    var t = '';
    try { t = String(item.typename); } catch (e) {}
    if (t === 'PathItem') { out.push(docPathRec(item)); return; }
    if (t === 'CompoundPathItem') {
      for (var i = 0; i < item.pathItems.length; i++) out.push(docPathRec(item.pathItems[i]));
      return;
    }
    if (t === 'GroupItem') {
      for (var j = 0; j < item.pageItems.length; j++) collectPaths(item.pageItems[j], out, depth + 1);
    }
  }

  function geom() {
    var doc = activeDoc();
    if (!doc) return J({ ok: false, msg: 'no-doc' });
    var sel = null;
    try { sel = doc.selection; } catch (e) { sel = null; }
    if (!sel || !sel.length) return J({ ok: false, msg: 'empty' });
    var items = [], uni = null, np = 0, na = 0;
    for (var i = 0; i < sel.length; i++) {
      var it = sel[i], rec = { kind: '', label: '', bounds: null, paths: [] };
      try { rec.kind = String(it.typename); } catch (e1) {}
      try { rec.label = String(it.name || ''); } catch (e2) {}
      // 中心必须只依赖几何：visibleBounds 含描边（0.5pt 描边会让中心偏 0.25pt）
      try { rec.bounds = it.geometricBounds; } catch (e3) {}
      if (!rec.bounds) { try { rec.bounds = it.visibleBounds; } catch (e3) {} }
      try { collectPaths(it, rec.paths, 0); } catch (e4) {}
      for (var k = 0; k < rec.paths.length; k++) { np++; na += rec.paths[k].pts.length; }
      if (rec.bounds) {
        if (!uni) uni = [rec.bounds[0], rec.bounds[1], rec.bounds[2], rec.bounds[3]];
        else {
          uni[0] = Math.min(uni[0], rec.bounds[0]); uni[1] = Math.min(uni[1], rec.bounds[1]);
          uni[2] = Math.max(uni[2], rec.bounds[2]); uni[3] = Math.max(uni[3], rec.bounds[3]);
        }
      }
      items.push(rec);
    }
    var abIdx = 0, abArr = doc.artboards[0].artboardRect;
    try {
      abIdx = doc.artboards.getActiveArtboardIndex();
      abArr = doc.artboards[abIdx].artboardRect;
    } catch (eAb) { abIdx = 0; abArr = doc.artboards[0].artboardRect; }
    return J({ ok: true, items: items, bounds: uni, paths: np, anchors: na, sel: sel.length,
               });
  }

  return { docInfo: docInfo, apply: apply, probe: probe, geom: geom };
})();
