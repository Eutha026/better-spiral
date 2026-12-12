#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""离线预览页生成器：把 ../index.html 改写成可以直接用浏览器打开的 demo 页。

为什么要生成：面板在 Illustrator 里靠 __adobe_cep__ 走宿主；在浏览器里没有它，
main.js 会降级成「纯预览」，正好可以用来看 UI 与几何对不对。

用法：
    python test/make-demo.py            # 生成全部预设
产物在 test/_out/ 下：
    demo-a.html  阿基米德 3.5 圈 3 臂
    demo-b.html  对数 2.5 圈 2 臂 + 中段经过 + 交替镜像
    demo-c.html  费马 4 圈 1 臂 + 末端收在
"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent          # BetterSpiral/test/
ROOT = HERE.parent                              # BetterSpiral/
OUT = HERE / "_out"

DEMOS = {
    "demo-a.html": "demo&family=arch&turns=3.5&arms=3",
    "demo-b.html": "demo&family=log&turns=2.5&arms=2&mirror=1&pin=mid",
    "demo-c.html": "demo&family=fermat&turns=4&arms=1&pin=end",
    "demo-d.html": "demo&presets=long&drawer=1&family=arch&turns=3&arms=3",
    "demo-empty.html": "demo&empty=1",
    "demo-click.html": "demo&autoclick=fermat&turns=3&arms=3",
    "demo-tag.html": "demo&family=arch&turns=3&arms=3&pin=tag",
    "demo-adjust.html": "demo&family=arch&turns=3&arms=3&pin=tag&adjust=1",
    "demo-pinrel.html": "demo&family=arch&turns=3&arms=3&pin=mid",
    "demo-pinabs.html": "demo&family=arch&turns=3&arms=3&pin=mid&autoclick=abs",
    "demo-multi.html": "demo&family=arch&turns=3&arms=3&pin=tag",
}


def build(src: str, query: str) -> str:
    html = src
    # 相对路径改成从 test/_out/ 回退两级
    html = html.replace('href="css/', 'href="../../css/')
    html = html.replace('src="src/', 'src="../../src/')
    html = html.replace('src="js/', 'src="../../js/')
    # 在第一个 <script> 之前塞一段改写 location.search，这样 seedDemo() 读得到
    seed = (
        "<script>/*demo*/try{history.replaceState(null,'','?%s')}catch(e){}</script>\n" % query
    )
    idx = html.find("<script")
    assert idx > 0
    return html[:idx] + seed + html[idx:]


def main() -> int:
    src = (ROOT / "index.html").read_text(encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    for name, q in DEMOS.items():
        (OUT / name).write_text(build(src, q), encoding="utf-8")
        print("写出", OUT / name)
    return 0


if __name__ == "__main__":
    sys.exit(main())
