# -*- coding: utf-8 -*-
"""把 0.10.11 追加进 STATUS.md。"""
import pathlib

p = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\STATUS.md")
s = p.read_text(encoding="utf-8")
sec = """
## 0.10.11 脱钉点改一维极角 + 锚点跟实际弧长（2026-12-13）

用户原话（m23528）：「我希望脱钉点只有对极坐标而言的一维自由度，不再允许通过拉半径来快速伸缩螺线的圈数。」「现在螺线即使在被脱钉点压得很小，也还是会按照原本的数目保留锚点，这算是一个问题。」；m23531「全默认，大开工。」（全默认 = 圆心 20pt 内冻结、锚点最少 2 个）。

### 一、切点拖动 = 只累计角度增量

`js/main.js` 的 `st.grip === 'e'` 分支整段重写：

```js
var ax = d.x - o.cx, ay = d.y - o.cy;
if (Math.hypot(ax, ay) < 20) return;                 // 圆心附近角度不可靠：冻结
var ang = Math.atan2(ay, ax);
if (st.cutPrevAng == null) { st.cutPrevAng = ang; st.cutThetaPrev = …; return; }  // 抓住不跳
var dth = wrap(ang - st.cutPrevAng);                 // 解缠到 ±π
var thNew = clamp(st.cutThetaPrev + dth, sol.thetaEnd*1e-4, sol.thetaEnd);
st.cutPrevAng = ang; st.cutThetaPrev = thNew;
var cf = S.cutFracAtTheta(sol, thNew);
```

删掉：241 点最近点搜索、连续性惩罚 `pen`、0.10.7 的 `maxStep = 0.45·TAU` 限幅（**限幅是在掩盖自由度错误，改成一维后不再需要**）。

四个退出点补 `st.cutPrevAng = null`。

### 二、锚点跟实际弧长

`src/spiral-core.js` 的 `breaks()`：

```js
var turnsDrawn = Math.max(1e-6, thEnd / TAU);
var nSeg = Math.min(400, Math.max(2, Math.round((o.density || 8) * turnsDrawn)));
```

原来 `(o.density||8) * sol.turns` 用的是**设定圈数**，所以切点压到只剩一小段弧时仍按整条螺线生成锚点，几十个点挤在几 pt 上。

### 三、验证

- 断言 99 全绿（15.2、18.3 按新语义重写为「沿圆弧转」）；模糊测试 8 个种子 0 失败。
- 金读数：`test/golden/0.10.11.json` 重采。与 0.9.39 基线的差异新增三处，归因实验证明**全部来自 breaks 段数**（把 nSeg 改回 `*sol.turns` 后这三处差异消失）：
  - `s13 多钉(长按2号)|meta`：`anchors [26,26,26] → [23,23,23]`（预期：段数跟实际弧长）
  - `s13/s14 |sol0..2`：`C2 [-758.5168,-426.376] → [168.2657,-12.6611]`（尾巴控制点；手柄长度由 2.16×d 变 0.33×d）
  - `s13/s14 |handle0..2` 随之移动
- 教训：`breaks()` 不只决定画多少点，还通过 `sol._curve` 的弧长影响 `cutFracAtTheta`，进而影响末段切线 → 手柄长度。改采样密度属于「行为改动」，必须重采金基线并逐条记差异，不能当成纯优化。
"""
p.write_text(s.rstrip() + "\n" + sec, encoding="utf-8")
print("STATUS appended, bytes:", p.stat().st_size)
