# -*- coding: utf-8 -*-
"""给 reltest.js 追加 0.1.17 的断言（壳/每臂手柄/死区/预设性质）。"""
import sys, pathlib

R = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\test\reltest.js")
s = R.read_text(encoding="utf-8")

anchor = """    st.adjust = false; bs.syncUI(); bs.draw();
  } catch (e) {"""
add = """    /* ---------------- 七、0.1.17：壳内平移 / 每臂手柄 / 死区 / 预设性质 ---------------- */
    reset(); st.arms = 3; bs.draw();
    var arm = (bs.tmpArms() || [])[0] || [], last = arm.length - 1;
    var per = Math.max(1, Math.round(last / st.turns));
    var A = arm[last], B = arm[Math.max(0, last - per)];
    var cc = st.center;
    var ra = Math.hypot(A.x - cc.x, A.y - cc.y), rb = Math.hypot(B.x - cc.x, B.y - cc.y);
    var amid = Math.atan2(A.y - cc.y, A.x - cc.x), rm = (ra + rb) / 2;
    var seam = { x: cc.x + rm * Math.cos(amid), y: cc.y + rm * Math.sin(amid) };
    ok('圈与圈之间的缝判为壳内', bs.inShell(seam),
      'r=' + rm.toFixed(1) + ' / 外 ' + ra.toFixed(1) + ' / 内 ' + rb.toFixed(1));
    ok('壳外判为外', !bs.inShell({ x: cc.x + ra * 1.35 * Math.cos(amid), y: cc.y + ra * 1.35 * Math.sin(amid) }));
    ok('尾巴不算进壳', !bs.inShell({ x: st.pin.x, y: st.pin.y }));

    // 缝里按下拖动 = 平移整条（不是重画）
    var before2 = { x: st.center.x, y: st.center.y, r: st.rEnd };
    var ps = at(seam.x, seam.y);
    down(ps); move({ x: ps.x + 26, y: ps.y }); up({ x: ps.x + 26, y: ps.y });
    ok('壳内（缝里）拖动 = 平移', Math.abs(st.center.x - before2.x) > 15 && Math.abs(st.rEnd - before2.r) < 0.01,
      '中心 x ' + before2.x.toFixed(1) + ' → ' + st.center.x.toFixed(1) + ' · rEnd=' + st.rEnd.toFixed(2));

    // 每条臂都有自己的外端手柄
    reset(); st.arms = 3; bs.draw();
    var hp = bs.outerPts();
    ok('每臂一个外端手柄', hp.length === 3, 'n=' + hp.length);
    var r0 = st.rEnd, c1x = st.center.x;
    var ph2 = at(hp[1].x, hp[1].y);
    down(ph2);
    var k2 = 1.3, sc2 = at(st.center.x + (hp[1].x - st.center.x) * k2, st.center.y + (hp[1].y - st.center.y) * k2);
    move(sc2); up(sc2);
    ok('拖第二臂的手柄也能缩放', Math.abs(st.rEnd / r0 - k2) < 0.05, 'rEnd/R0=' + (st.rEnd / r0).toFixed(3));
    ok('拖第二臂手柄：圆心不动', Math.abs(st.center.x - c1x) < 0.01);

    // 调节态死区：贴着 C2 但没抓到（9→15px）→ 钉不动
    reset(); st.arms = 1; bs.enterAdjust();
    var gp = bs.gripPts();
    var keep2 = { x: st.pin.x, y: st.pin.y };
    var dz = 12 / (window.__bs.st ? 1 : 1);
    var pDz = at(gp.c2.x, gp.c2.y);
    pDz = { x: pDz.x + 12, y: pDz.y };   // 12 屏幕像素，落在 9–15 的死区里
    down(pDz); up(pDz);
    ok('C2 的 9–15px 是死区，钉不动', d2(st.pin, keep2) < 1e-9, 'pin=(' + st.pin.x.toFixed(1) + ',' + st.pin.y.toFixed(1) + ')');

    // 90px 之外：忽略
    var pFar = at(gp.p.x + 200 / (window.__bs ? 1 : 1), gp.p.y);
    var pFar2 = { x: at(gp.p.x, gp.p.y).x + 200, y: at(gp.p.x, gp.p.y).y };
    down(pFar2); up(pFar2);
    ok('离抓手 90px 之外的单击被忽略', d2(st.pin, keep2) < 1e-9);

    // 90px 之内：仍然点哪儿钉去哪儿
    var pNear = { x: at(gp.p.x, gp.p.y).x + 40, y: at(gp.p.x, gp.p.y).y + 20 };
    down(pNear); up(pNear);
    ok('90px 之内的单击仍能挪钉', d2(st.pin, keep2) > 1, 'Δ=' + d2(st.pin, keep2).toFixed(1));

    // 预设带回钉的性质
    reset(); st.pinKind = 'abs';
    var saved = bs.curParams();
    ok('预设里记了钉的性质', saved.pin && saved.pin.kind === 'abs', saved.pin && saved.pin.kind);
    st.pinKind = 'rel';
    var pp = saved; pp.name = '临时';
    try { bs.loadPreset(pp); } catch (e) { L.push('载入抛错 ' + e.message); }
    ok('载入后恢复钉的性质', st.pinKind === 'abs', st.pinKind);

    st.adjust = false; st.arms = 1; bs.syncUI(); bs.draw();
  } catch (e) {"""

if s.count(anchor) != 1:
    print("FAIL anchor hits=%d" % s.count(anchor)); sys.exit(1)
s = s.replace(anchor, add, 1)
R.write_text(s, encoding="utf-8")
print("ok reltest +11")
