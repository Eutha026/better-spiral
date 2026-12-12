# -*- coding: utf-8 -*-
"""修 reltest 里「拖手柄：锁定后落在长轴上」的像素取整口径。
MouseEvent.clientX/Y 是整数：期望值必须用取整后的像素换算回文档，
否则在缩放小时（headless 800x600 → view.scale=0.5）1px≈2pt，容差 1.0 必然误报。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.join(ROOT, 'test', 'reltest.js')

s = io.open(T, 'rb').read().decode('utf-8')
crlf = '\r\n' in s
s = s.replace('\r\n', '\n')

OLD = """    var want = { x: tgC.C2.x + 14, y: tgC.C2.y + 9 };
    var kBefore = st.c2.k;
    down(sC2); move(at(want.x, want.y)); up(at(want.x, want.y));"""
NEW = """    var wantPx = at(tgC.C2.x + 14, tgC.C2.y + 9);
    var rc0 = rect();
    // clientX/Y 是整数：期望值必须用取整后的像素换回文档，否则小缩放下 1px≈2pt 会误报
    var want = bs.s2d(Math.round(wantPx.x) - rc0.left, Math.round(wantPx.y) - rc0.top);
    var kBefore = st.c2.k;
    down(sC2); move(wantPx); up(wantPx);"""
if s.count(OLD) != 1:
    sys.stderr.write('MISS %d\n' % s.count(OLD)); raise SystemExit(2)
s = s.replace(OLD, NEW)

if crlf:
    s = s.replace('\n', '\r\n')
io.open(T, 'wb').write(s.encode('utf-8'))
print('OK')
