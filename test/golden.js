/* 0.10.0-a1 金读数（golden readings）
   目的：在改数据层之前，先用**当前这版**跑一遍固定操作链，把「界面上能看见的数字」记下来。
   换层之后跑同一份脚本，数字必须逐位相同 —— 只允许 STATUS.md 差异表里列出的那几条不同。
   记录的量都是**界面量**（文档坐标的钉、手柄、核返回值、锚点数），不记录内部字段名，
   所以数据层换掉以后本脚本不用改。 */
(function () {
  var b = window.__bs;
  if (!b) { document.getElementById('out').textContent = 'ERR: NO __bs'; return; }
  function r4(v) { return Math.round(v * 1e4) / 1e4; }
  function pt(p) { return p ? [r4(p.x), r4(p.y)] : null; }
  function reset() {
    var st = b.st;
    st.center = null; st.rEnd = null; st.pinMode = 'none'; st.pins = []; st.pinIdx = 0;
    st.multi = false; st.adjust = false; st.turns = 3; st.arms = 3; st.thetaV = 0;
    st.mirror = false; st.family = 'arch'; st.growth = 1.2; st.ccw = true;
    st.cutFrac = 0.2; st.ref = null;
    b.draw();
  }
  /* 一套标准本体：圆心 (0,0)，半径 250；文档坐标 = 画布坐标 × scale（这里只关心相对关系） */
  function body() {
    b.ops.setCenter({ x: 0, y: 0 });
    b.ops.setRadius(250);
  }
  function read() {
    var n = Math.max(1, Math.round(b.st.arms || 1));
    var sol = b.tmpSol();
    var arms = b.tmpArms() || [];
    var act = b.st.pins[b.st.pinIdx] || b.st.pins[0];
    var out = { multi: !!b.st.multi, pinIdx: b.st.pinIdx, kind: act ? act.kind : null,
                pins: [], handles: [], sol: [], anchors: [] };
    for (var k = 0; k < n; k++) {
      out.pins.push(pt(b.st.multi ? b.pinDocPt(k) : b.pinDocPt(0)));
      var tg = sol && sol.pins && sol.pins[k];
      out.sol.push(tg ? { P: pt(tg.P), E: pt(tg.E), C2: pt(tg.C2) } : null);
      // 真正画出来的尾巴控制点：核返回的 C2 是臂 0 系 → 转到文档坐标
      out.handles.push(tg && tg.C2 ? pt(b.armPoint(tg.C2, k, n, { thetaV: b.st.thetaV })) : null);
      out.anchors.push(arms[k] ? arms[k].length : 0);
    }
    out.activeHandle = pt(b.handleDoc());
    return out;
  }
  var SC = [
    ['s01 落钉', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); }],
    ['s02 拖钉', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.dragPinTo(0, { x: 320, y: -140 }); }],
    ['s03 拖手柄', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.dragHandleTo({ x: 360, y: -60 }); }],
    ['s04 切绝对', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.setKind('abs'); }],
    ['s05 绝对后拖钉', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.setKind('abs'); b.ops.dragPinTo(0, { x: 120, y: 260 }); }],
    ['s06 半径x2', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.setRadius(500); }],
    ['s07 半径/2', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.setRadius(125); }],
    ['s08 相位30度', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.setTheta(30); }],
    ['s09 臂数4', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.setArms(4); }],
    ['s10 圈数5', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.setTurns(5); }],
    ['s11 交替镜像', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.setAlternating(true); }],
    ['s12 平移圆心', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.setCenter({ x: 40, y: 60 }); }],
    ['s13 多钉(长按2号)', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.holdPin(1); }],
    ['s14 多钉后切2号', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.holdPin(1); b.ops.switchPin(1); }],
    ['s15 多钉2号切绝对', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.holdPin(1); b.ops.switchPin(1); b.ops.setKind('abs'); }],
    ['s16 多钉后退出', function () { body(); b.ops.dropPin({ x: 300, y: -120 }); b.ops.holdPin(1); b.ops.exitMultiPin(); }]
  ];
  var res = [];
  SC.forEach(function (sc) {
    try {
      reset(); sc[1](); b.draw();
      res.push({ name: sc[0], read: read() });
    } catch (e) {
      res.push({ name: sc[0], error: String(e && e.message || e) });
    }
  });
  document.getElementById('out').textContent = '@@GOLDEN@@' + JSON.stringify({ ver: (window.__bsVer || 'unknown'), scenarios: res }) + '@@END@@';
})();
