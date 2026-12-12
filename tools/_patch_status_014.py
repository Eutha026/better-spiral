# -*- coding: utf-8 -*-
"""给 STATUS.md 追加 0.1.14 的变更小节。"""
import pathlib, sys

P = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\STATUS.md")
raw = P.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8").replace("\r\n", "\n")

ADD = """
## 六、0.1.14（2026-12-08）钉的两种性质与手势

- **钉分相对/绝对**，默认相对，键 `bs.pinkind.v1`，**不进预设**（预设只存几何）。
  - 相对：形状参数（`turns/rEnd/thetaV/rRatio|angDeg/cutFrac`）是主数据，钉只是投影。刚体手势（拖圆心）只改圆心，`back/rRatio/turns` 一个数都不变；拖半径/朝向时钉按同一相对量跟着走。`endFromPin()` 在这种模式下被显式跳过。
  - 绝对：钉的文档坐标是主数据。拖圆心后钉不动、形状重解；切模式时只做一次表示转换（`pinToRel`/`pinFromRel`），不重解、不位移。
  - 视觉：相对=实心菱形，绝对=十字+空心圆；状态行写「已钉（相对|绝对）· 跟随 N 条臂」。
- **手势（用户定的规则）**：无螺线时单击=定圆心、拖动=同时定半径与朝向；已有螺线时拖中心=整体平移、拖除中心外任意点=调半径与朝向、**单击空白=忽略**（不再重开一根）。重来用 Esc：先退调节态，不在调节态就清空并提示。
- 修掉的既有 bug：`js/main.js:155` 残留 `CS`（旧 CSInterface 方案的名字），`BS.docInfo()` 返回 `ok:false` 时抛 `ReferenceError`，`loadDoc` 整条死掉、面板停在「未连接」。已改 `cep`。
- 体素化验收：`test/_out/reltest.html`（内联脚本，同源才给行号）**ALL PASS 30**，其中「拖圆心=整体平移」实测中心 (236.29, 318.15)、半径 250.00 不变、`back` 不变；「拖别处」`rEnd=206.724`。核心断言 `core.test.js` 仍 74 passed。
"""
if "## 六、0.1.14" in t:
    print("SKIP already"); sys.exit(0)
t = t.rstrip("\n") + "\n" + ADD
if crlf: t = t.replace("\n", "\r\n")
P.write_bytes(t.encode("utf-8"))
print("ok  STATUS + 0.1.14 小节")
