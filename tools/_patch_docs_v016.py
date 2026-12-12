# -*- coding: utf-8 -*-
"""0.1.16 收尾：清单 E 段补两条实测事实，STATUS.md 追加一节。"""
import pathlib

CK = pathlib.Path(r"D:\deepseek harness\GongZuoQv\tools\panel-checklist.md")
raw = CK.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8")
if crlf: t = t.replace("\r\n", "\n")
anchor = "\n## F. 更新日志"
add = """
- **双击不是两个独立的事件**（2026-12-09 实测）：`mousedown` 的 `e.detail` 在第二下就是 2，第二下若照常进入拖拽判定，手抖 1–2px 就会被当成一次拖动（把曲线拖歪再被 `dblclick` 覆盖，用户看到的是「双击把东西弄乱了」）。在 `detail >= 2` 时直接放弃拖拽、只留给 `dblclick` 处理。
- **鼠标事件坐标是整数**（2026-12-09 实测）：Chrome 的 `MouseEvent({clientX: 812.37})` 进到处理器里是 `812`。用合成事件测「拖拽跟手」时，期望值必须按取整后的坐标算，否则永远差 0.3–0.7 个文档单位，看起来像几何误差，其实是测试口径错。
"""
assert t.count(anchor) == 1
t = t.replace(anchor, add + anchor, 1)
if crlf: t = t.replace("\n", "\r\n")
CK.write_bytes(t.encode("utf-8"))

ST = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\STATUS.md")
s = ST.read_text(encoding="utf-8")
sec = """
## 七、0.1.16：手势收敛 + 双击=钉（2026-12-09）

**改了什么**

- 手势只剩两类：抓圆心或曲线上任意位置 = 整条平移；抓外端点 = 缩放 + 旋转（比例式 `rEnd = r0 × |光标−c| / d0`，按下不跳）。
- 外端抓手按钉的性质挪位置：相对钉画在钉上（P），绝对钉画在切点 E（此时钉是固定标记，不可拖）。
- 双击：无钉时在双击处召唤钉并进调节态；有钉时双击任意处进出调节态。`Backspace` 退出调节态，`Delete` 删钉，`Esc` 维持原义。
- 删掉三个入口：`＋ 在预览上点一下` 按钮、整条钉状态栏、`尾巴` 开关。`相对/绝对` 只在调节态出现。
- 视野自适应从「双击」改到画布右上角 `⤢` 小按钮；滚轮缩放与空格/中键平移保留。

**证据**

- `python BetterSpiral/test/make-reltest.py` → `test/_out/reltest.html`：**ALL PASS 32**（相对钉不变量、绝对钉不动、拖圆心/拖曲线/拖外端、双击召唤与进出、Backspace/Delete、UI 显隐、⤢ 可点）。
- 离线截图：`demo-a.html`（无钉，圆心 + 外端两个抓手）、`demo-adjust.html`（调节态，切点蓝环 + 手柄方块 + 钉菱形）。
- 打包 42,061 B 装到 `%APPDATA%\\Adobe\\CEP\\extensions\\com.eutha.betterspiral`，md5 与仓库一致（`index.html 4926ebb4`、`js/main.js e0b59a82`、`css/main.css 2573ab1d`）。

**留给用户验的**

1. 抓外端拖动：应该「按下去不跳、松手不跑」，缩放与转向同时进行。
2. 双击空白召唤钉 → 双击任意处退出 → `Delete` 删钉。
3. 调节态外不显示「相对/绝对」，也不该再看到 `＋`、`尾巴` 和状态行。
4. 绝对钉时平移整条：钉必须原地不动，尾巴自己重解。
"""
if "## 七、0.1.16" not in s:
    s = s.rstrip() + "\n" + sec
ST.write_text(s, encoding="utf-8")
print("ok checklist + status")
