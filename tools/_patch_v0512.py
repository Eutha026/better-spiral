# -*- coding: utf-8 -*-
"""0.5.12：绝对钉按臂隔离。

之前：`ensurePins()` 用 `st.pins.push(st.pins[0])` 让三条臂共用同一个对象，
绝对钉只有一个 pinAbs；`pinsForSolve` 对每条臂做 invArmPoint(pinAbs,k)，
`buildArms` 再转回去 —— 恒等 —— 于是三条枝都落在同一个文档点。

现在：绝对钉进「已隔离」形态，每臂一份自己的文档坐标（默认按 120° 展开）；
切回相对钉再合并成一个共享对象（相对量按臂旋转本来就有意义）。
"""
import io

def rd(p):
    return io.open(p, encoding='utf-8').read().replace('\r\n', '\n')
def wr(p, s):
    io.open(p, 'w', encoding='utf-8', newline='\r\n').write(s)

M = 'js/main.js'; s = rd(M); hits = []

# 1) isolateAbsPins / relinkPins 定义（放在 clonePin 之后）
old = """/** 视图字段 → pins[pinIdx] */"""
new = """/** 0.5.12：绝对钉按臂隔离 —— 每颗钉各有自己的文档坐标，互不牵连。
    进绝对钉的那一刻，把当前一颗按各臂的旋转位置展开成 n 份（默认就是 120° 分开）。 */
function isolateAbsPins() {
  if (!st.multi || !Array.isArray(st.pins) || !st.pins.length) return;
  var n = Math.max(1, Math.round(st.arms || 1));
  var src = st.pins[st.pinIdx] || st.pins[0];
  var P0 = src && src.pinAbs ? { x: src.pinAbs.x, y: src.pinAbs.y } : null;
  if (!P0) return;
  var out = [];
  for (var k = 0; k < n; k++) {
    var q = clonePin(src);
    q.linked = false;
    // pinAbs 一律是文档坐标；armPoint 把「臂 0 的那一点」转到第 k 条臂上
    q.pinAbs = st.center ? armPoint(P0, k, n, { thetaV: st.thetaV }) : { x: P0.x, y: P0.y };
    out.push(q);
  }
  st.pins = out;
  if (st.pins[st.pinIdx]) st.pin = { x: st.pins[st.pinIdx].pinAbs.x, y: st.pins[st.pinIdx].pinAbs.y };
}
/** 切回相对钉 = 回到对称组：三条臂重新共用一个对象 */
function relinkPins() {
  if (!st.multi || !Array.isArray(st.pins) || !st.pins.length) return;
  var m = clonePin(st.pins[st.pinIdx] || st.pins[0]);
  m.linked = true;
  if (st.pinRel) m.rel = { rRatio: st.pinRel.rRatio, angDeg: st.pinRel.angDeg || 0 };
  for (var k = 0; k < st.pins.length; k++) st.pins[k] = m;
}

/** 视图字段 → pins[pinIdx] */"""
assert s.count(old) == 1, 'insert helpers'
s = s.replace(old, new); hits.append('helpers')

# 2) ensurePins：绝对钉新增臂不许共用对象
old = """  // 新增的臂共用同一个 pin 对象：初始态所有臂对称，长按某颗才拆出私有副本
  while (st.pins.length < n) st.pins.push(st.pins[0]);"""
new = """  // 新增的臂：相对钉共用同一个对象（对称），绝对钉必须各自一份坐标（0.5.12）
  while (st.pins.length < n) {
    if (st.pinKind === 'abs') {
      var qa = clonePin(st.pins[0]); qa.linked = false;
      if (st.pins[0].pinAbs) qa.pinAbs = armPoint(st.pins[0].pinAbs, st.pins.length, n, { thetaV: st.thetaV });
      st.pins.push(qa);
    } else st.pins.push(st.pins[0]);
  }"""
assert s.count(old) == 1, 'ensurePins'
s = s.replace(old, new); hits.append('ensurePins')

# 3) setPinKind：进绝对 → 立刻隔离；回相对 → 重新合并
old = """    if (st.multi && st.pin && st.pins && st.pins[st.pinIdx]) {
      st.pins[st.pinIdx].pinAbs = { x: st.pin.x, y: st.pin.y };
    }"""
new = """    if (st.multi && st.pin && st.pins && st.pins[st.pinIdx]) {
      st.pins[st.pinIdx].pinAbs = { x: st.pin.x, y: st.pin.y };
      isolateAbsPins();              // 0.5.12：进绝对钉 → 每臂一份文档坐标
    }"""
assert s.count(old) == 1, 'setPinKind abs'
s = s.replace(old, new); hits.append('setPinKind abs')

old = """    var P = st.pin;                  // 此刻仍是绝对坐标主数据
    st.pinKind = 'rel';
    if (P) st.pinRel = pinToRel(P);
    syncPin();"""
new = """    var P = st.pin;                  // 此刻仍是绝对坐标主数据
    st.pinKind = 'rel';
    if (P) st.pinRel = pinToRel(P);
    relinkPins();                    // 0.5.12：回相对钉 = 回到对称组
    syncPin();"""
assert s.count(old) == 1, 'setPinKind rel'
s = s.replace(old, new); hits.append('setPinKind rel')

# 4) 预设：绝对钉坐标一起存
old = """                 c2Off: q.c2Off ? { dx: num(q.c2Off.dx, 4), dy: num(q.c2Off.dy, 4) } : null,
                 L: q.linked ? 1 : 0 };"""
new = """                 c2Off: q.c2Off ? { dx: num(q.c2Off.dx, 4), dy: num(q.c2Off.dy, 4) } : null,
                 pinAbs: q.pinAbs ? { x: num(q.pinAbs.x, 3), y: num(q.pinAbs.y, 3) } : null,
                 L: q.linked ? 1 : 0 };"""
assert s.count(old) == 1, 'curParams pinAbs'
s = s.replace(old, new); hits.append('curParams pinAbs')

old = """        r.c2Off = q.c2Off ? { dx: q.c2Off.dx, dy: q.c2Off.dy } : null;
        return r;"""
new = """        r.c2Off = q.c2Off ? { dx: q.c2Off.dx, dy: q.c2Off.dy } : null;
        r.pinAbs = q.pinAbs ? { x: q.pinAbs.x, y: q.pinAbs.y } : null;
        return r;"""
assert s.count(old) == 1, 'loadPreset pinAbs'
s = s.replace(old, new); hits.append('loadPreset pinAbs')

old = """        } else { st.pins[mi].linked = false; }"""
new = """        } else { st.pins[mi].linked = false; }
      }
      // 0.5.12：绝对钉按臂隔离 —— 预设里带了 pinAbs 就各用各的
      if (st.pinKind === 'abs' && p.pins.some(function (q) { return !!q.pinAbs; })) {
        for (var ai = 0; ai < st.pins.length; ai++) {
          st.pins[ai].linked = false;
          if (p.pins[ai] && p.pins[ai].pinAbs) st.pins[ai].pinAbs = { x: p.pins[ai].pinAbs.x, y: p.pins[ai].pinAbs.y };
        }
        if (st.pins[0].pinAbs) st.pin = { x: st.pins[0].pinAbs.x, y: st.pins[0].pinAbs.y };
      }"""
assert s.count(old) == 1, 'loadPreset isolate'
s = s.replace(old, new); hits.append('loadPreset isolate')

old = "var VER = '0.5.11';"
new = "var VER = '0.5.12';"
assert s.count(old) == 1
s = s.replace(old, new); hits.append('VER')
wr(M, s)

H = 'index.html'; h = rd(H)
n = h.count('?v=0.5.11'); assert n == 3, 'index ?v count=%d' % n
wr(H, h.replace('?v=0.5.11', '?v=0.5.12')); hits.append('index?v x3')
print('patched:', ', '.join(hits))
