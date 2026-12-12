# -*- coding: utf-8 -*-
import pathlib
P = pathlib.Path(r"C:\Users\yanzh\Desktop\交接-回执-lead.md")
s = P.read_text(encoding="utf-8")
reps = [
 ("[lead] B8 同一位置连抓四次 abs\n  (-189.99,215.17) → (281.34,56.95) → (-91.35,-272.12) → (-189.99,215.17)",
  "[lead] B8 当前方块位置连抓四次 abs\n  (281.34,56.95) → (-91.35,-272.12) → (-189.99,215.17) → (281.34,56.95)"),
 ("这个数等于弦长 `2r·sin(60°)`，此处 `r=|手柄−圆心|≈287.0`（494 附近；实测 497.171）。",
  "这个数等于弦长 `2r·sin(60°)`：`r=|手柄−圆心|=287.0`，`2×287.0×sin60°=497.1`，与实测 497.171 一致。"),
 ("`pinIdx=0` 时两帧相同，非 0 臂就是错帧",
  "`pinIdx=0` 时臂 0 与文档重合成一点，非 0 臂就是错帧"),
]
for a, b in reps:
    assert a in s, a[:30]
    s = s.replace(a, b)
P.write_text(s, encoding="utf-8")
print("receipt updated")
