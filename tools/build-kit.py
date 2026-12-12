#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把 BetterSpiral 打成金标准安装包。

输出：D:\\DSH-DongXi\\更好的螺旋（对Illustrator开发，支持热更新，扔进具有完全权限的dsh对话框即可装载 By Eutha）.zip

包内结构（对应 install.ps1 的假设）：
    AGENT-PROMPT.txt
    install.ps1
    README.md
    extension/            <- 运行时文件，全部来自 BetterSpiral/
        index.html
        css/main.css
        js/main.js
        jsx/host.jsx
        src/spiral-core.js
        CSXS/manifest.xml

不写版本号在文件名里（金标准命名），1.0.0 起带更新通道（js/update.js + 仓库 version.json），所以写「支持热更新」。
"""
import os
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent           # BetterSpiral/
OUT_DIR = Path(r"D:\DSH-DongXi")
NAME = "更好的螺旋（对Illustrator开发，支持热更新，扔进具有完全权限的dsh对话框即可装载 By Eutha）.zip"

RUNTIME = [
    "index.html",
    "css/main.css",
    "js/main.js",
    "jsx/host.jsx",
    "src/spiral-core.js",
    "CSXS/manifest.xml",
]
TOP = ["AGENT-PROMPT.txt", "install.ps1", "README.md"]


def main() -> int:
    missing = [p for p in RUNTIME + TOP if not (ROOT / p).is_file()]
    if missing:
        print("缺少文件，打包中止：")
        for m in missing:
            print("  -", m)
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / NAME
    if out.exists():
        out.unlink()

    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in TOP:
            z.write(ROOT / p, p)
        for p in RUNTIME:
            z.write(ROOT / p, "extension/" + p.replace("/", "\\"))

    size = out.stat().st_size
    print("打包完成：%s" % out)
    print("大小：%d B（%.1f KB）" % (size, size / 1024.0))
    with zipfile.ZipFile(out) as z:
        for n in z.namelist():
            print("  ", n)
    return 0


if __name__ == "__main__":
    sys.exit(main())
