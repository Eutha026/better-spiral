# -*- coding: utf-8 -*-
import pathlib
p = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\STATUS.md")
s = p.read_text(encoding="utf-8")
sec = """
## 0.10.12 脱钉点拖动方向修正（2026-12-13）

用户原话（m23626）：「你方向写反了（！！！）大开工。」随后确认我理解正确：**拖脱钉点时，切点绕圆心朝与手指相反的方向移动**。

### 读数（`test/probe-dir.js`，单钉、光标每步逆时针 6.87°）

修前：

```
光标 122.11 → 切点 108.36
光标 128.98 → 切点 101.48
光标 156.49 → 切点  73.98      每步 −6.87°，正好反向
```

修后（`thNew = st.cutThetaPrev − dth`）：

```
光标 122.11 → 切点 122.11
光标 128.98 → 切点 128.98
光标 156.49 → 切点 156.49      每步 0.00° 误差，切点正好在手指下
```

### 未查清的机制（记为 TODO，不许当已解决）

`cutByArc(cv, thetaEnd, frac)` 与 `cutFracAtTheta(sol, theta)` 名义上互为反函数（前者 frac↑ ⇒ θ↓，后者 θ↑ ⇒ frac↓），
往返应当是恒等的，但实测正向写入再读回就是反的。目前按**实测符号**取负，并由断言把关；机制仍待查：
下一个动这段的人应该先用 `test/probe-map.js` 打印 `θ → cutFrac → θ` 的往返表，确认反在第几步。

### 断言

- 新增 `19 脱钉点跟手：切点角 == 光标角（≤1°）`，实测 `worst=0.00°`。
- `15.2` 改成「来回各转一圈，量 cutFrac 跨度」，实测跨度 `[0.000, 0.800+]` 量级 → 通过（旧写法把方向写死，符号一改就挂）。
- 全量 **ALL PASS 100**；模糊测试 8 种子 0 失败。
- 金读数：`test/golden/0.10.12.json` 重采；与 0.9.39 基线共 56 处差异（0.10.x 家族累计，逐条在 0.10.0/0.10.11 两节记过）。

### 安装

`index 3cabba09`(5037 B) / `js/main.js cf74fc8f`(130,579 B) / `jsx 59674e4e` / `core 70236281`(23,978 B) / `css dee8a2ae` / `manifest 706b7442`；Ai 重开 PID 23572。
"""
p.write_text(s.rstrip() + "\n" + sec, encoding="utf-8")
print("STATUS bytes:", p.stat().st_size)
