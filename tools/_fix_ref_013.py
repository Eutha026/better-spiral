# -*- coding: utf-8 -*-
"""修参考层手柄坐标 + 升 ?v= + 重打包 + 覆盖安装。只跑一次，跑完可删。"""
import re, sys, subprocess, zipfile, hashlib
from pathlib import Path

ROOT = Path(r"D:\deepseek harness\GongZuoQv")
BS = ROOT / "BetterSpiral"
HOST = BS / "jsx" / "host.jsx"
IDX = BS / "index.html"
ZIP = Path(r"D:\DSH-DongXi\更好的螺旋（对Illustrator开发，扔进具有完全权限的dsh对话框即可装载 By Eutha）.zip")
DEST = Path(r"C:\Users\yanzh\AppData\Roaming\Adobe\CEP\extensions\com.eutha.betterspiral")


def read_norm(p):
    b = p.read_bytes()
    crlf = b"\r\n" in b
    return b.decode("utf-8").replace("\r\n", "\n"), crlf


def write_norm(p, t, crlf):
    if crlf:
        t = t.replace("\r\n", "\n").replace("\n", "\r\n")
    p.write_bytes(t.encode("utf-8"))


# ---- 1. host.jsx：手柄从绝对坐标改成相对锚点的增量 ----
t, crlf = read_norm(HOST)
lines = t.split("\n")
hit = [i for i, l in enumerate(lines) if "pts.push([q.anchor[0]" in l]
assert len(hit) == 1, hit
i = hit[0]
ind = lines[i][: len(lines[i]) - len(lines[i].lstrip())]
lines[i:i + 1] = [
    ind + "// 手柄一律存「相对锚点的增量」，与 spiral-core 的 inX/outX 同一约定；",
    ind + "// drawRef 会把它加回锚点再变换。存绝对坐标会被当增量再加一次 → 曲线炸成针形（2026-12-08 实测）。",
    ind + "pts.push([q.anchor[0], q.anchor[1],",
    ind + "  q.leftDirection[0] - q.anchor[0], q.leftDirection[1] - q.anchor[1],",
    ind + "  q.rightDirection[0] - q.anchor[0], q.rightDirection[1] - q.anchor[1]]);",
]
write_norm(HOST, "\n".join(lines), crlf)
print("[1] host.jsx 已改：", HOST.stat().st_size, "B")

# ---- 2. index.html：?v= 补丁号 +1 ----
t, crlf = read_norm(IDX)
vs = sorted(set(re.findall(r"\?v=(0\.1\.(\d+))", t)))
print("[2] 现有版本引用：", vs)
if vs:
    nxt = max(int(x[1]) for x in vs) + 1
    t = re.sub(r"\?v=0\.1\.\d+", "?v=0.1.%d" % nxt, t)
    write_norm(IDX, t, crlf)
    print("[2] index.html -> ?v=0.1.%d" % nxt)
else:
    print("[2] 没找到 ?v=，跳过")

# ---- 3. 重打包 ----
r = subprocess.run([sys.executable, str(BS / "tools" / "build-kit.py")],
                   capture_output=True, text=True)
print("[3] build-kit rc=%s" % r.returncode)
print((r.stdout or "").strip()[-500:])
if r.returncode != 0:
    print((r.stderr or "").strip()[-800:])
    raise SystemExit("打包失败，不安装")
assert ZIP.exists(), "zip 不存在"

# ---- 4. 覆盖安装 ----
n = 0
with zipfile.ZipFile(ZIP) as zf:
    for name in zf.namelist():
        if not name.startswith("extension/") or name.endswith("/"):
            continue
        rel = name[len("extension/"):]
        dst = DEST / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes(zf.read(name))
        n += 1
print("[4] 安装 %d 个文件 -> %s" % (n, DEST))

for f in ["index.html", "js/main.js", "jsx/host.jsx", "src/spiral-core.js"]:
    p = DEST / f
    print("    %-20s %s %d B" % (f, hashlib.md5(p.read_bytes()).hexdigest()[:8], p.stat().st_size))
