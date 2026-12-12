# -*- coding: utf-8 -*-
"""把 0.1.27 记进 STATUS.md（§十）。"""
import pathlib

p = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\STATUS.md")
s = p.read_text(encoding="utf-8") if p.exists() else "# BetterSpiral 状态\n"
if "§十" in s:
    print("already")
else:
    s = s.rstrip("\n") + """

## §十、0.1.27 —— 画板跟着刷新走 + fit 的目标改成「画板 ∪ 参考 ∪ 螺线」

- **画板快照过期**（用户实测：在奇怪画板的临时文件里开面板，回到主画板后参考被画到画板外）
  真因：`js/main.js` 的 `AB` 只在 `loadDoc()` 启动时读一次，同时承担「坐标映射基准 / 画板边框 / fit 目标」三种角色；三者同源，过期时内部仍然自洽，所以「应用后一切完美」——错的是位置，不是相对关系。
  修法：`jsx/host.jsx` 的 `geom()` 回传 `ab` / `abIndex` / `abCount`（活动画板用 `doc.artboards.getActiveArtboardIndex()`）；`refRefresh()` 拿到后覆盖 `AB`、`layout()`、再 `fitView()`。
- **fit 目标**：`fitView()` 改成「画板 ∪ 参考 ∪ 螺线」，并对退化包围盒（单点、细线）补到最小 20pt，避免 scale 爆掉。⤢ 与刷新选区共用这一个函数。
- **画布底色**：`.stage` 从 `var(--bg)`(#232323) 改成 `#1b1b1b`，与更好的旋转一致。注意：两边**画板填充本来就都是 `#1b1b1b`**，肉眼差异来自画布底色。
- 证据：`node BetterSpiral/test/make-reltest.js`（断言 82 条全绿，其中 `fit：画板 在视野内 x 146→311 / y 698→932`、`fit：超界参考 在视野内 x 1034→1118 / y 709→793`、`fit：退化参考不炸 zoom=0.659`）。
- 安装：`index.html d94f7ab1` / `js/main.js d4213d66`(78,504 B) / `jsx/host.jsx 4886d983`(9,537 B) / `css/main.css 818a2f37` / `src/spiral-core.js a245a97f` / `CSXS/manifest.xml 706b7442`；zip 49,199 B。
"""
    p.write_text(s, encoding="utf-8")
    print("status +§十")
