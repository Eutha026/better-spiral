# -*- coding: utf-8 -*-
"""收尾：STATUS.md 追加 §十二，panel-checklist E 段 +1。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATUS = os.path.join(ROOT, 'STATUS.md')
CK = os.path.join(os.path.dirname(ROOT), 'tools', 'panel-checklist.md')


def load(p):
    s = io.open(p, 'rb').read().decode('utf-8')
    return s.replace('\r\n', '\n'), ('\r\n' in s)


def save(p, s, crlf):
    if crlf:
        s = s.replace('\n', '\r\n')
    io.open(p, 'wb').write(s.encode('utf-8'))


st, st_crlf = load(STATUS)
BLOCK = u"""
## 十二、0.5.1（多钉）

- 数据层从「一颗钉 → N 条臂投影」改成「**N 颗钉，每条臂一份**」：`st.pins[k]` 各自持有 `rel`（相对量）或 `pinAbs`（绝对坐标）＋ `cutFrac` ＋ `c2Rel`/`c2Abs`；`st.pin / st.pinRel / st.cutFrac / st.c2 / st.c2Abs` 降级为「**当前臂的视图**」，所以 0.1.x 的全部交互代码（抓手、吸附、方向锁、双击复位、预设）一行没改。
- 核 `src/spiral-core.js`：`solve()` 收 `o.pins`，对每条臂单独解一次尾巴（`buildArms` 里 `buildArm(sol, o, pinsA[i], th)`），镜像只作用于**本体**，尾巴各自独立；`anchorCount` 按臂累加。
- 坐标约定：钉一律存在**臂 0 坐标系**里；绝对钉解前用 `invArmPoint` 反变换，抓手上屏时用 `armPoint` 正变换。
- 交互：调节态点任意臂的钉 = 切到那条臂（`hitAnyPin`）；双击召唤 = 所有臂从这一颗钉重新继承；新增臂继承臂 0。
- 画法：8 色轮换（`PINCOL`），当前调节臂不透明，其余 0.5 透明度。
- 预设：结构仍是 v1，只多一个可选 `pins` 数组；`pin` 字段固定写**臂 0**，旧版读到的就是臂 0 那条尾巴。
- 断言 **93 条全绿**，新增 12 条。
- 两处测试口径修正（都是测试自己错）：① `MouseEvent.clientX` 是整数 × 小缩放（headless 800×600 → `view.scale=0.5`）时 1px ≈ 2pt，「落在长轴上」容差 1.0 被误报 → 期望值改用取整后的像素换算回文档；②「1 号臂画钉点 = 0 号转 120°」是错的——多钉后每条臂画自己的钉，不共用一颗。
- 落盘：zip 51,909 B；安装目录 6 文件 md5 `index.html a3f456d5`(5,460B)、`js/main.js 50fcf998`(87,365B)、`jsx/host.jsx 59674e4e`(9,445B)、`src/spiral-core.js 6e80b02a`(22,714B)、`css/main.css 3c473808`(8,684B)、`CSXS/manifest.xml 706b7442`(1,557B)。
- 计时：`bs-051 @ 20:42:10 → bs-051-done @ 20:47:43` = **5 分 33 秒**。
- 未做（留给 0.5.2）：左侧滑动条切换臂（`● ① 相对|绝对`、8 色、横向滚动）、长按 300ms 召唤、每条臂独立的钉性质（现为全局 `pinKind`）。
"""
if '## 十二、0.5.1' in st:
    sys.stderr.write('STATUS 已有 §十二，跳过\n')
else:
    save(STATUS, st.rstrip('\n') + '\n' + BLOCK, st_crlf)
    print('STATUS +§十二')

ck, ck_crlf = load(CK)
LINE = (u'- 多钉：核 `buildArms` 里 `arm = base.map(mirror + rot)` 会把尾巴做成臂的附属物；'
        u'要每条臂的尾巴独立，必须让核按臂收 `pinSol`（`buildArm(sol, o, pinSol, thDraw)`），'
        u'面板侧再怎么换算都绕不过去。实测 0.5.1（2026-12-11）：改之前 `grep pins src/spiral-core.js` 0 命中。\n')
if 'arm = base.map(mirror + rot)' in ck:
    sys.stderr.write('清单已有该条，跳过\n')
else:
    # 插在 E 段末尾：找到 E 段之后的下一个 `## ` 标题
    i = ck.find('\n## E')
    if i < 0:
        sys.stderr.write('找不到 E 段\n'); raise SystemExit(2)
    j = ck.find('\n## ', i + 1)
    if j < 0:
        j = len(ck)
        ck2 = ck.rstrip('\n') + '\n' + LINE + '\n'
    else:
        ck2 = ck[:j].rstrip('\n') + '\n' + LINE + ck[j:]
    save(CK, ck2, ck_crlf)
    print('CHECKLIST +1 (E)')
