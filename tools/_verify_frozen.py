# -*- coding: utf-8 -*-
"""核对冻结包：列出内容，并与仓库当前文件比 md5。"""
import hashlib, pathlib, zipfile

ZIP = pathlib.Path(r"D:\deepseek harness\GongZuoQv\_frozen\BetterSpiral-0.9.39-frozen.zip")
REPO = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
z = zipfile.ZipFile(ZIP)
for i in z.infolist():
    print("%8d  %s" % (i.file_size, i.filename))
print("--- md5 vs repo")
for n in ["index.html", "js/main.js", "jsx/host.jsx", "src/spiral-core.js", "css/main.css", "CSXS/manifest.xml"]:
    try:
        a = hashlib.md5(z.read(n)).hexdigest()[:8]
    except KeyError:
        print(n, "MISSING in zip")
        continue
    b = hashlib.md5((REPO / n).read_bytes()).hexdigest()[:8]
    print("%-24s zip %s  repo %s  %s" % (n, a, b, "OK" if a == b else "DIFF"))
