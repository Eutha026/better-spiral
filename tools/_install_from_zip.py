# -*- coding: utf-8 -*-
"""把刚打好的 zip 里的 extension/* 覆盖安装到本机 CEP 目录，并核对 md5。"""
import hashlib, pathlib, shutil, sys, zipfile

ZIP = pathlib.Path(r"D:\DSH-DongXi\更好的螺旋（对Illustrator开发，扔进具有完全权限的dsh对话框即可装载 By Eutha）.zip")
DEST = pathlib.Path(r"C:\Users\yanzh\AppData\Roaming\Adobe\CEP\extensions\com.eutha.betterspiral")
SRC = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")

if not ZIP.exists():
    print("NO ZIP", ZIP); sys.exit(1)
n = 0
with zipfile.ZipFile(ZIP) as z:
    for info in z.infolist():
        if info.filename.startswith("extension/") and not info.is_dir():
            rel = info.filename[len("extension/"):]
            out = DEST / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            with z.open(info) as f, open(out, "wb") as g:
                shutil.copyfileobj(f, g)
            n += 1
print("installed files:", n)

def md5(p):
    return hashlib.md5(p.read_bytes()).hexdigest()

for rel in ["index.html", "js/main.js", "jsx/host.jsx", "src/spiral-core.js", "css/main.css", "CSXS/manifest.xml"]:
    a = SRC / rel
    b = DEST / rel
    same = a.exists() and b.exists() and md5(a) == md5(b)
    print(("OK  " if same else "DIFF") + "  %-22s %s  %d B" % (rel, md5(b)[:8] if b.exists() else "--------", b.stat().st_size if b.exists() else -1))
