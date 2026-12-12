# -*- coding: utf-8 -*-
"""0.5.1 补丁 b：预设里 pin 改写成「臂 0」、载入后视图与 pins[0] 对齐、__bs 导出 armPoint。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIN = os.path.join(ROOT, 'js', 'main.js')


def load(p):
    s = io.open(p, 'rb').read().decode('utf-8')
    return s.replace('\r\n', '\n'), ('\r\n' in s)


def save(p, s, crlf):
    if crlf:
        s = s.replace('\n', '\r\n')
    io.open(p, 'wb').write(s.encode('utf-8'))


def sub(t, old, new, tag):
    n = t.count(old)
    if n != 1:
        sys.stderr.write('MISS [%s] %d 次\n%s\n' % (tag, n, old[:400]))
        raise SystemExit(2)
    print('  ok ' + tag)
    return t.replace(old, new)


main, crlf = load(MAIN)

main = sub(main, """    // 0.5.1 多钉：附加字段，旧版读不到就退回上面的 pin，格式仍是 v1
    saveActivePin();
    base.pins = (st.pins || []).slice(0, Math.max(1, Math.round(st.arms || 1))).map(function (q) {
      return { rRatio: num(q.rel ? q.rel.rRatio : 1, 4),
               angDeg: num(q.rel ? q.rel.angDeg : 0, 2),
               cutFrac: num(q.cutFrac == null ? 0.2 : q.cutFrac, 4),
               c2: { k: num(q.c2Rel ? q.c2Rel.k : 1 / 3, 4),
                     angDeg: num((q.c2Rel ? q.c2Rel.ang : 0) * R2D, 2) } };
    });
  }
  return base;""",
           """    // 0.5.1 多钉：附加字段 pins；pin 仍写「臂 0」，这样旧版/旧预设读到的还是同一条尾巴
    saveActivePin();
    var listP = (st.pins || []).slice(0, Math.max(1, Math.round(st.arms || 1)));
    if (listP.length) {
      base.pins = listP.map(function (q) {
        return { rRatio: num(q.rel ? q.rel.rRatio : 1, 4),
                 angDeg: num(q.rel ? q.rel.angDeg : 0, 2),
                 cutFrac: num(q.cutFrac == null ? 0.2 : q.cutFrac, 4),
                 c2: { k: num(q.c2Rel ? q.c2Rel.k : 1 / 3, 4),
                       angDeg: num((q.c2Rel ? q.c2Rel.ang : 0) * R2D, 2) } };
      });
      base.pin = { mode: 'tag', rRatio: base.pins[0].rRatio, angDeg: base.pins[0].angDeg,
                   cutFrac: base.pins[0].cutFrac, c2: base.pins[0].c2, kind: st.pinKind };
    }
  }
  return base;""",
           'B1 pin 写臂 0')

main = sub(main, """        r.c2Rel = q.c2 ? { k: q.c2.k, ang: (q.c2.angDeg || 0) * D2R } : { k: 1 / 3, ang: 0 };
        return r;
      });
    }""",
           """        r.c2Rel = q.c2 ? { k: q.c2.k, ang: (q.c2.angDeg || 0) * D2R } : { k: 1 / 3, ang: 0 };
        return r;
      });
      // 视图字段对齐臂 0（预设里的 pin 是臂 0，但当前臂可能不是，不对齐就会把臂 0 写坏）
      st.pinIdx = 0;
      if (st.pins[0].rel) st.pinRel = { rRatio: st.pins[0].rel.rRatio, angDeg: st.pins[0].rel.angDeg };
      st.cutFrac = st.pins[0].cutFrac;
      var c0r = st.pins[0].c2Rel || { k: 1 / 3, ang: 0 };
      st.c2 = { k: c0r.k, ang: c0r.ang }; st.c2Rel = { k: c0r.k, ang: c0r.ang };
      if (!st.center || !st.rEnd) { st.pendingPin = st.pinRel; st.pin = null; }
      else { var P2 = pinFromRel(st.pinRel); if (P2) st.pin = P2; }
    }""",
           'B2 载入对齐臂 0')

main = sub(main, """  switchPinIdx: switchPinIdx, pinHandlePt: pinHandlePt, pinDocPt: pinDocPt,""",
           """  switchPinIdx: switchPinIdx, pinHandlePt: pinHandlePt, pinDocPt: pinDocPt, armPoint: armPoint,""",
           'B3 导出 armPoint')

save(MAIN, main, crlf)
print('WRITTEN main=%d' % len(main))
